package android.content.res;

import java.io.*;
import java.nio.file.*;

// Test stand-in: serves files from app/src/main/assets on disk.
public class AssetManager {
    private final Path root;
    public AssetManager(Path root) { this.root = root; }
    public String[] list(String dir) throws IOException {
        File[] files = root.resolve(dir).toFile().listFiles();
        if (files == null) return new String[0];
        String[] names = new String[files.length];
        for (int i = 0; i < files.length; i++) names[i] = files[i].getName();
        return names;
    }
    public InputStream open(String name) throws IOException {
        Path p = root.resolve(name).normalize();
        if (!p.startsWith(root)) throw new FileNotFoundException(name);
        return Files.newInputStream(p);
    }
}
