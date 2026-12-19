package app.vyayam.training;

import android.content.res.AssetManager;
import android.net.Uri;
import java.io.*;
import java.net.InetAddress;
import java.nio.file.Paths;

// Runs the real TvReceiver outside Android. Commands on stdin:
//   approve <ticket>   state <query string>   quit
public final class TvHarness {
    public static void main(String[] args) throws Exception {
        TvReceiver tv = new TvReceiver(new AssetManager(Paths.get(args[0]).toAbsolutePath().normalize()),
            InetAddress.getByName("127.0.0.1"));
        System.out.println("PAIR " + tv.pairingAddress());
        System.out.println("VIEW " + tv.address());
        System.out.flush();
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        for (String line; (line = in.readLine()) != null; ) {
            if (line.startsWith("approve ")) System.out.println("APPROVED " + tv.approve(line.substring(8).trim()));
            else if (line.startsWith("state ")) { tv.update(Uri.parse("/tv-state?" + line.substring(6))); System.out.println("STATE ok"); }
            else if (line.equals("quit")) break;
            System.out.flush();
        }
        tv.close();
        System.exit(0);
    }
}
