package app.vyayam.training;

import android.content.res.AssetManager;
import android.net.Uri;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Local receiver for TV, laptop and tablet browsers on the same network.
// Only packaged receiver assets, guide videos and the current timer are reachable,
// and only through this session's secret path (or the two-minute QR pairing page).
final class TvReceiver implements Closeable {
    static final int PREFERRED_PORT = 8642;
    private static final Pattern RANGE = Pattern.compile("(?im)^Range: *bytes=(\\d*)-(\\d*) *\r?$");
    private static final String SECURITY =
        "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\n";
    private static final String PAGE_POLICY = "Content-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-inline'; "
        + "style-src 'unsafe-inline'; img-src data:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'\r\n";

    private final ServerSocket server;
    private final AssetManager assets;
    private final InetAddress shown;
    private final String prefix = "/" + UUID.randomUUID().toString().replace("-", "").substring(0, 16) + "/";
    private final Set<String> tvFiles, guideFiles;
    private final Map<String, byte[]> cache = Collections.synchronizedMap(new LinkedHashMap<String, byte[]>(16, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, byte[]> eldest) { return size() > 12; }
    });
    private final Map<String, Long> tickets = new LinkedHashMap<>();
    private final Set<String> approved = new HashSet<>();
    private final ThreadPoolExecutor clients = new ThreadPoolExecutor(4, 16, 15, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(64));
    private volatile String state = "{\"guide\":\"\",\"label\":\"\",\"clock\":\"\",\"playing\":false,\"rate\":1,\"seq\":0}";
    private long seq;

    TvReceiver(AssetManager assets, InetAddress shown) throws IOException {
        this.assets = assets;
        this.shown = shown;
        tvFiles = new HashSet<>(Arrays.asList(assets.list("tv")));
        guideFiles = new HashSet<>();
        for (String name : assets.list("guides")) if (name.endsWith(".webm")) guideFiles.add(name);
        server = open();
        new Thread(this::listen, "VYAYAM-TV").start();
    }

    // A fixed port keeps the pairing address the same every time; fall back if it is taken.
    private static ServerSocket open() throws IOException {
        ServerSocket socket = new ServerSocket();
        socket.setReuseAddress(true);
        try { socket.bind(new InetSocketAddress(PREFERRED_PORT), 32); }
        catch (IOException busy) { socket.close(); socket = new ServerSocket(0, 32); }
        return socket;
    }

    // Addresses another device can reach: Wi-Fi first, then the phone's own hotspot, then Ethernet.
    // Mobile-data, VPN and loopback interfaces are skipped.
    static List<InetAddress> candidateAddresses() {
        List<Object[]> found = new ArrayList<>();
        try {
            for (NetworkInterface nic : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!nic.isUp() || nic.isLoopback() || nic.isVirtual()) continue;
                String name = nic.getName().toLowerCase(Locale.ROOT);
                if (name.matches("(rmnet|ccmni|pdp|clat|v4-|tun|ppp|ipsec|dummy|ifb|p2p).*")) continue;
                int rank = name.startsWith("wlan0") ? 0 : name.matches("(wlan|swlan|ap|softap).*") ? 1
                    : name.startsWith("eth") ? 2 : 3;
                for (InetAddress a : Collections.list(nic.getInetAddresses()))
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) found.add(new Object[]{rank, a});
            }
        } catch (SocketException ignored) {}
        found.sort((x, y) -> Integer.compare((Integer) x[0], (Integer) y[0]));
        List<InetAddress> out = new ArrayList<>();
        for (Object[] f : found) out.add((InetAddress) f[1]);
        return out;
    }

    private String origin() { return "http://" + shown.getHostAddress() + ":" + server.getLocalPort(); }
    String pairingAddress() { return origin() + "/"; }
    String address() { return origin() + prefix; }

    private synchronized String issueTicket() {
        pruneTickets();
        if (tickets.size() >= 32) {
            String oldest = tickets.keySet().iterator().next();
            tickets.remove(oldest);
            approved.remove(oldest);
        }
        String ticket = UUID.randomUUID().toString();
        tickets.put(ticket, now() + 120000);
        return ticket;
    }
    private static long now() { return android.os.SystemClock.elapsedRealtime(); }
    private void pruneTickets() {
        long now = now();
        tickets.values().removeIf(deadline -> deadline <= now);
        approved.retainAll(tickets.keySet());
    }
    synchronized boolean approve(String ticket) {
        pruneTickets();
        return ticket != null && tickets.containsKey(ticket) && approved.add(ticket);
    }
    private synchronized int ticketStatus(String ticket) {
        pruneTickets();
        if (approved.remove(ticket)) {
            tickets.remove(ticket);
            return 200;
        }
        return tickets.containsKey(ticket) ? 202 : 410;
    }

    void update(Uri uri) {
        try {
            String guide = uri.getQueryParameter("guide");
            JSONObject current = new JSONObject();
            current.put("guide", guide != null && tvFiles.contains(guide + ".mp4") ? guide : "");
            current.put("label", clip(uri.getQueryParameter("label"), 120));
            current.put("clock", clip(uri.getQueryParameter("clock"), 16));
            current.put("playing", "true".equals(uri.getQueryParameter("playing")));
            double rate = Double.parseDouble(uri.getQueryParameter("rate"));
            current.put("rate", Double.isNaN(rate) ? 1 : Math.max(0.25, Math.min(4, rate)));
            synchronized (this) { current.put("seq", ++seq); }
            state = current.toString();
        } catch (Exception ignored) {}
    }
    private static String clip(String value, int max) {
        if (value == null) return "";
        return value.length() > max ? value.substring(0, max) : value;
    }

    private byte[] asset(String name) throws IOException {
        byte[] cached = cache.get(name);
        if (cached != null) return cached;
        try (InputStream input = assets.open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) != -1) out.write(buffer, 0, count);
            byte[] bytes = out.toByteArray();
            cache.put(name, bytes);
            return bytes;
        }
    }

    private void listen() {
        while (!server.isClosed()) {
            try {
                Socket peer = server.accept();
                if (!lan(peer.getLocalAddress())) { peer.close(); continue; }
                try { clients.execute(() -> serve(peer)); }
                catch (RejectedExecutionException busy) { peer.close(); }
            } catch (IOException closed) { break; }
        }
    }
    // Answer only on local-network interfaces, never on a public (mobile-data) address.
    private static boolean lan(InetAddress local) {
        return local.isSiteLocalAddress() || local.isLinkLocalAddress() || local.isLoopbackAddress();
    }

    private static final class Reply {
        String status = "404 Not Found", mime = "text/plain; charset=utf-8", extra = "";
        byte[] body = "Not found".getBytes(StandardCharsets.US_ASCII);
        void ok(String type, byte[] content) { status = "200 OK"; mime = type; body = content; }
    }

    private void serve(Socket peer) {
        try (Socket socket = peer) {
            socket.setSoTimeout(10000);
            socket.setTcpNoDelay(true);
            BufferedInputStream in = new BufferedInputStream(socket.getInputStream());
            ByteArrayOutputStream request = new ByteArrayOutputStream();
            int marker = 0;
            while (request.size() < 8192) {
                int c = in.read();
                if (c < 0) return;
                request.write(c); marker = (marker << 8) | c;
                if (marker == 0x0d0a0d0a) break;
            }
            String headers = request.toString("US-ASCII");
            String[] first = headers.split("\r\n", 2)[0].split(" ");
            Reply reply = new Reply();
            boolean head = first.length == 3 && first[0].equals("HEAD");
            if (first.length != 3 || !(head || first[0].equals("GET"))) {
                reply.status = "405 Method Not Allowed";
                reply.extra = "Allow: GET, HEAD\r\n";
            } else {
                route(first[1].split("\\?", 2)[0], reply);
            }
            int start = 0, length = reply.body.length;
            if (reply.mime.startsWith("video/")) {
                reply.extra += "Accept-Ranges: bytes\r\n";
                Matcher range = RANGE.matcher(headers);
                if (range.find()) {
                    int size = reply.body.length;
                    try {
                        int end;
                        if (range.group(1).isEmpty()) { // suffix range: last N bytes
                            int suffix = Integer.parseInt(range.group(2));
                            if (suffix <= 0) throw new NumberFormatException();
                            start = Math.max(0, size - suffix); end = size - 1;
                        } else {
                            start = Integer.parseInt(range.group(1));
                            end = range.group(2).isEmpty() ? size - 1 : Math.min(size - 1, Integer.parseInt(range.group(2)));
                        }
                        if (start > end || start >= size) throw new NumberFormatException();
                        length = end - start + 1;
                        reply.extra += "Content-Range: bytes " + start + "-" + end + "/" + size + "\r\n";
                        reply.status = "206 Partial Content";
                    } catch (NumberFormatException invalid) {
                        reply.status = "416 Range Not Satisfiable";
                        reply.extra += "Content-Range: bytes */" + size + "\r\n";
                        start = length = 0;
                    }
                }
            }
            String cache = reply.mime.startsWith("video/") ? "Cache-Control: private, max-age=3600\r\n" : "Cache-Control: no-store\r\n";
            String policy = reply.mime.startsWith("text/html") ? PAGE_POLICY : "";
            OutputStream out = new BufferedOutputStream(socket.getOutputStream(), 65536);
            out.write(("HTTP/1.1 " + reply.status + "\r\nContent-Type: " + reply.mime + "\r\nContent-Length: " + length
                    + "\r\n" + reply.extra + cache + SECURITY + policy + "Connection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            if (!head) out.write(reply.body, start, length);
            out.flush();
        } catch (IOException ignored) {}
    }

    private void route(String path, Reply reply) throws IOException {
        if (path.equals("/") || path.equals("/index.html")) {
            reply.ok("text/html; charset=utf-8", new String(asset("qr/pair.html"), StandardCharsets.UTF_8)
                .replace("PAIR_TICKET", issueTicket()).getBytes(StandardCharsets.UTF_8));
        } else if (path.equals("/qr.js")) {
            reply.ok("application/javascript; charset=utf-8", asset("qr/qrcode.js"));
        } else if (path.startsWith("/pair/")) {
            int result = ticketStatus(path.substring(6));
            reply.status = result == 200 ? "200 OK" : result == 202 ? "202 Accepted" : "410 Gone";
            reply.body = result == 200 ? prefix.getBytes(StandardCharsets.US_ASCII) : new byte[0];
        } else if (path.equals(prefix.substring(0, prefix.length() - 1))) {
            reply.status = "301 Moved Permanently";
            reply.extra = "Location: " + prefix + "\r\n";
            reply.body = new byte[0];
        } else if (path.startsWith(prefix)) {
            String name = path.substring(prefix.length());
            if (name.isEmpty()) name = "view.html";
            if (name.equals("state")) reply.ok("application/json; charset=utf-8", state.getBytes(StandardCharsets.UTF_8));
            else if (name.endsWith(".mp4") && tvFiles.contains(name)) reply.ok("video/mp4", asset("tv/" + name));
            else if (name.endsWith(".webm") && guideFiles.contains(name)) reply.ok("video/webm", asset("guides/" + name));
            else if (name.equals("view.html") && tvFiles.contains(name)) reply.ok("text/html; charset=utf-8", asset("tv/view.html"));
        } else if (path.endsWith("/state")) {
            // An old session's receiver page: tell it the session ended so it returns to pairing.
            reply.status = "410 Gone";
            reply.body = new byte[0];
        }
    }

    @Override public void close() {
        try { server.close(); } catch (IOException ignored) {}
        clients.shutdown();
    }
}
