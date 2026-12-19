package org.json;

import java.util.*;

// Test stand-in: insertion-ordered object with JSON string escaping.
public class JSONObject {
    private final Map<String, Object> values = new LinkedHashMap<>();
    public JSONObject put(String key, Object value) { values.put(key, value); return this; }
    private static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20 || c == ' ' || c == ' ') b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
    @Override public String toString() {
        StringBuilder b = new StringBuilder("{");
        for (Map.Entry<String, Object> e : values.entrySet()) {
            if (b.length() > 1) b.append(',');
            Object v = e.getValue();
            b.append(quote(e.getKey())).append(':');
            if (v == null) b.append("null");
            else if (v instanceof Number || v instanceof Boolean) b.append(v);
            else b.append(quote(v.toString()));
        }
        return b.append('}').toString();
    }
}
