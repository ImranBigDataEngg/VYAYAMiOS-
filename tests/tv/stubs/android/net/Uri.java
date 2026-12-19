package android.net;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

// Test stand-in with only what TvReceiver uses.
public class Uri {
    private final Map<String, String> query = new HashMap<>();
    private Uri(String q) {
        for (String part : q.split("&")) {
            if (part.isEmpty()) continue;
            String[] kv = part.split("=", 2);
            query.put(URLDecoder.decode(kv[0], StandardCharsets.UTF_8), kv.length > 1 ? URLDecoder.decode(kv[1], StandardCharsets.UTF_8) : "");
        }
    }
    public static Uri parse(String s) { int i = s.indexOf('?'); return new Uri(i < 0 ? "" : s.substring(i + 1)); }
    public String getQueryParameter(String key) { return query.get(key); }
}
