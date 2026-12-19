package app.vyayam.training;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.webkit.*;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private PermissionRequest cameraRequest;
    private ValueCallback<Uri[]> photoSelection;
    private static final int SELECT_HEADSHOT = 2;
    private volatile TvReceiver tv;
    private int tvGeneration;

    private void stopTv() {
        tvGeneration++;
        if (tv != null) { tv.close(); tv = null; }
        getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (web != null) web.evaluateJavascript("window.tvConnected=false", null);
    }
    private void chooseTv() {
        if (tv != null) { showTvAddress(); return; }
        new android.app.AlertDialog.Builder(this).setTitle("Cast to TV")
            .setMessage("TV browser works on smart TVs, laptops, tablets and iPads in any modern browser (Chrome, Edge, Safari, Firefox, Silk). Put both devices on the same Wi-Fi, or connect them to this phone's hotspot. For whole-screen mirroring with sound, choose wireless display.")
            .setPositiveButton("TV browser", (d,w) -> startTv())
            .setNeutralButton("Wireless display", (d,w) -> {
                try { startActivity(new android.content.Intent(android.provider.Settings.ACTION_CAST_SETTINGS)); }
                catch (android.content.ActivityNotFoundException e) { startTv(); }
            }).setNegativeButton(android.R.string.cancel, null).show();
    }
    private void showTvAddress() {
        final TvReceiver receiver = tv;
        new android.app.AlertDialog.Builder(this).setTitle("Connect your TV")
            .setMessage("On the same Wi-Fi or this phone's hotspot, open this address in the browser on your TV, laptop or tablet. It shows a QR code; scan it here. The screen stays on while sharing; keep VYAYAM open.\n\n" + receiver.pairingAddress())
            .setPositiveButton("Scan TV code", (d,w) -> web.evaluateJavascript("window.scanTvCode()", null))
            .setNeutralButton("Manual address", (d,w) -> new android.app.AlertDialog.Builder(this)
                .setTitle("Manual TV connection").setMessage("Enter the full address in the TV browser. Anyone on the network with this address can view the guide and timer.\n\n" + receiver.address())
                .setPositiveButton(android.R.string.ok, null).show())
            .setNegativeButton("Stop sharing", (d,w) -> stopTv()).show();
    }
    private void startTv() {
        final int generation = ++tvGeneration;
        new Thread(() -> {
            try {
                java.util.List<java.net.InetAddress> candidates = TvReceiver.candidateAddresses();
                if (candidates.isEmpty()) throw new IOException("no local network");
                java.net.InetAddress address = candidates.get(0);
                TvReceiver receiver = new TvReceiver(getAssets(), address);
                runOnUiThread(() -> {
                    if (generation != tvGeneration || isFinishing() || isDestroyed()) { receiver.close(); return; }
                    tv = receiver;
                    // A locked phone stops sharing (onStop), so keep the screen awake while a TV follows along.
                    getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    web.evaluateJavascript("window.tvConnected=true; window.refreshTv()", null);
                    showTvAddress();
                });
            } catch (Exception e) {
                runOnUiThread(() -> { if (generation == tvGeneration)
                    android.widget.Toast.makeText(this, "Connect the phone to Wi-Fi, or turn on its hotspot, and try again.", android.widget.Toast.LENGTH_LONG).show(); });
            }
        }, "VYAYAM-TV-start").start();
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(Color.rgb(246, 246, 239));
        getWindow().setNavigationBarColor(Color.rgb(246, 246, 239));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        FrameLayout viewport = new FrameLayout(this);
        viewport.setBackgroundColor(Color.rgb(246, 246, 239));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            viewport.setOnApplyWindowInsetsListener((view, insets) -> {
                int occupied = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime();
                Insets safe = insets.getInsets(occupied);
                // Resize the WebView itself, including fixed HTML controls and modal dialogs.
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        // Android 8–10 use the decor's default system-bar fitting and adjustResize.
        web = new WebView(this);
        viewport.addView(web);
        setContentView(viewport);
        viewport.requestApplyInsets();
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView failed, RenderProcessGoneDetail detail) {
                if (cameraRequest != null) {
                    cameraRequest = null;
                }
                photoSelection = null;
                web = null;
                ViewGroup parent = (ViewGroup) failed.getParent();
                if (parent != null) parent.removeView(failed);
                failed.destroy();
                LinearLayout recovery = new LinearLayout(MainActivity.this);
                recovery.setOrientation(LinearLayout.VERTICAL);
                int margin = (int) (24 * getResources().getDisplayMetrics().density);
                recovery.setPadding(margin, margin, margin, margin);
                TextView message = new TextView(MainActivity.this);
                message.setTextSize(18);
                message.setText("Android WebView stopped. Reopen your journal to resume saved sets. If this repeats, update Android System WebView.");
                recovery.addView(message);
                Button retry = new Button(MainActivity.this);
                retry.setText("Reopen VYAYAM");
                retry.setOnClickListener(view -> recreate());
                recovery.addView(retry);
                recovery.addView(new View(MainActivity.this), new LinearLayout.LayoutParams(1, 0, 1f));
                TextView credit = new TextView(MainActivity.this);
                credit.setGravity(android.view.Gravity.CENTER);
                credit.setText(R.string.recovery_credit);
                recovery.addView(credit);
                viewport.addView(recovery);
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (r.isForMainFrame() && r.hasGesture() && local(r.getUrl()) && "/cast".equals(r.getUrl().getPath())) {
                    chooseTv();
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri uri = r.getUrl();
                String path = uri.getPath();
                if (local(uri) && "/tv-pair".equals(path)) {
                    TvReceiver receiver = tv;
                    boolean ok = receiver != null && receiver.approve(uri.getQueryParameter("ticket"));
                    return new WebResourceResponse("text/plain", "utf-8", ok ? 200 : 410,
                        ok ? "OK" : "Expired", Collections.singletonMap("Cache-Control", "no-store"),
                        new ByteArrayInputStream(new byte[0]));
                }
                if (local(uri) && "/tv-state".equals(path)) {
                    TvReceiver receiver = tv;
                    if (receiver != null) receiver.update(uri);
                    return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                }
                if (local(uri) && path != null && path.matches("/[A-Za-z0-9_./-]+") && !path.contains("..")) {
                    try {
                        String mime = mimeType(path);
                        return new WebResourceResponse(mime, mime.startsWith("text/") ? "utf-8" : null, getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "utf-8", 404, "Missing", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (view.getUrl() == null || !local(Uri.parse(view.getUrl())) || photoSelection != null) {
                    callback.onReceiveValue(null);
                    return true;
                }
                android.content.Intent pick = new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(android.content.Intent.CATEGORY_OPENABLE).setType("image/*");
                if (Build.VERSION.SDK_INT >= 33) {
                    android.content.Intent photos = new android.content.Intent(android.provider.MediaStore.ACTION_PICK_IMAGES)
                            .setType("image/*");
                    if (photos.resolveActivity(getPackageManager()) != null) pick = photos;
                }
                photoSelection = callback;
                try { startActivityForResult(pick, SELECT_HEADSHOT); }
                catch (android.content.ActivityNotFoundException e) {
                    photoSelection = null;
                    callback.onReceiveValue(null);
                    android.widget.Toast.makeText(MainActivity.this, "No photo picker available.", android.widget.Toast.LENGTH_SHORT).show();
                }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!local(request.getOrigin()) || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    if (cameraRequest != null) cameraRequest.deny();
                    cameraRequest = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, 1);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (cameraRequest == request) cameraRequest = null;
            }
        });
        web.loadUrl("https://" + HOST + "/index.html");
    }
    private static boolean local(Uri uri) { return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1; }
    private static String mimeType(String path) {
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".mp4")) return "video/mp4";
        if (path.endsWith(".webm")) return "video/webm";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 1 && cameraRequest != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) cameraRequest.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else cameraRequest.deny();
            cameraRequest = null;
        }
    }
    @Override protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SELECT_HEADSHOT || photoSelection == null) return;
        Uri selected = result == RESULT_OK && data != null ? data.getData() : null;
        ValueCallback<Uri[]> callback = photoSelection;
        photoSelection = null;
        callback.onReceiveValue(selected != null && "content".equals(selected.getScheme()) ? new Uri[]{selected} : null);
    }
    @Override protected void onRestart() {
        super.onRestart();
        if (web != null && photoSelection == null) web.evaluateJavascript("!document.querySelector('#avatarSetup')?.open && window.showDailyQuote && window.showDailyQuote()", null);
    }
    @Override protected void onStop() {
        stopTv();
        if (web != null) web.evaluateJavascript("window.pausePace && window.pausePace(); window.stopCoach && window.stopCoach(); window.pauseMovementGuide && window.pauseMovementGuide()", null);
        super.onStop();
    }
    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.vyayamBack ? window.vyayamBack() : false", result -> {
            if (!"true".equals(result)) super.onBackPressed();
        });
    }
    @Override protected void onDestroy() {
        if (cameraRequest != null) cameraRequest.deny();
        if (photoSelection != null) { photoSelection.onReceiveValue(null); photoSelection = null; }
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
