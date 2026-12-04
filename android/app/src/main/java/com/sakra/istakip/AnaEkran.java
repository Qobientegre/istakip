package com.sakra.istakip;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Üretim İş Takip — Android kabuğu.
 * Google Drive (Apps Script) veya fabrika ağındaki Windows sunucusunun adresini uygulama içinde açar.
 * Geri tuşu: önceki sayfa; ana sayfada menü (adres değiştir, yenile, çık).
 */
public class AnaEkran extends Activity {
    private static final int DOSYA_SEC = 7;
    private WebView web;
    private SharedPreferences ayar;
    private ValueCallback<Uri[]> dosyaGeriDonus;
    private boolean hataGosteriliyor = false;

    @Override
    protected void onCreate(Bundle durum) {
        super.onCreate(durum);
        Window pencere = getWindow();
        pencere.setStatusBarColor(Color.parseColor("#12294A"));
        ayar = getSharedPreferences("istakip", MODE_PRIVATE);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setSupportMultipleWindows(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setUserAgentString(s.getUserAgentString() + " IsTakipUygulama/2.0");

        CookieManager cerez = CookieManager.getInstance();
        cerez.setAcceptCookie(true);
        cerez.setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest istek) {
                String sema = istek.getUrl().getScheme();
                if ("http".equals(sema) || "https".equals(sema)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, istek.getUrl())); } catch (Exception e) { /* yok say */ }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest istek, WebResourceError hata) {
                if (istek.isForMainFrame()) baglantiHatasi();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> geriDonus, FileChooserParams parametre) {
                if (dosyaGeriDonus != null) dosyaGeriDonus.onReceiveValue(null);
                dosyaGeriDonus = geriDonus;
                try {
                    startActivityForResult(parametre.createIntent(), DOSYA_SEC);
                } catch (Exception e) {
                    dosyaGeriDonus = null;
                    return false;
                }
                return true;
            }
        });

        web.setDownloadListener((url, ajan, icerik, tur, uzunluk) ->
            Toast.makeText(this, "Dosya indirme işlemlerini (yedek, Excel) bilgisayardan yapın.", Toast.LENGTH_LONG).show());

        String adres = ayar.getString("adres", BuildConfig.VARSAYILAN_ADRES);
        if (durum != null) web.restoreState(durum);
        else if (adres == null || adres.isEmpty()) adresSor(true);
        else web.loadUrl(adres);
    }

    @Override
    protected void onActivityResult(int kod, int sonuc, Intent veri) {
        if (kod == DOSYA_SEC && dosyaGeriDonus != null) {
            dosyaGeriDonus.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(sonuc, veri));
            dosyaGeriDonus = null;
        } else {
            super.onActivityResult(kod, sonuc, veri);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle durum) {
        super.onSaveInstanceState(durum);
        web.saveState(durum);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack() && !hataGosteriliyor) {
            web.goBack();
            return;
        }
        new AlertDialog.Builder(this)
            .setTitle("İş Takip")
            .setItems(new String[]{"Sayfayı yenile", "Sunucu adresini değiştir", "Uygulamadan çık"}, (d, secim) -> {
                if (secim == 0) yenile();
                else if (secim == 1) adresSor(false);
                else finish();
            })
            .show();
    }

    private void yenile() {
        hataGosteriliyor = false;
        String adres = ayar.getString("adres", "");
        if (adres.isEmpty()) adresSor(true); else web.loadUrl(adres);
    }

    private void baglantiHatasi() {
        if (hataGosteriliyor || isFinishing()) return;
        hataGosteriliyor = true;
        web.stopLoading();
        web.setVisibility(View.INVISIBLE);
        new AlertDialog.Builder(this)
            .setTitle("Sunucuya ulaşılamadı")
            .setMessage("İnternet veya fabrika ağı bağlantınızı kontrol edin.\n\nWindows sunucusu kullanıyorsanız telefon aynı Wi-Fi ağında olmalı ve sunucu bilgisayarı açık olmalıdır.\n\nAdres: " + ayar.getString("adres", ""))
            .setCancelable(false)
            .setPositiveButton("Tekrar dene", (d, w) -> { web.setVisibility(View.VISIBLE); yenile(); })
            .setNeutralButton("Adresi değiştir", (d, w) -> { web.setVisibility(View.VISIBLE); hataGosteriliyor = false; adresSor(false); })
            .setNegativeButton("Çık", (d, w) -> finish())
            .show();
    }

    private void adresSor(boolean zorunlu) {
        int bosluk = (int) (20 * getResources().getDisplayMetrics().density);
        LinearLayout kutu = new LinearLayout(this);
        kutu.setOrientation(LinearLayout.VERTICAL);
        kutu.setPadding(bosluk, bosluk / 2, bosluk, 0);
        TextView aciklama = new TextView(this);
        aciklama.setText("Google Drive sürümü için web uygulaması adresini (https://script.google.com/macros/s/…/exec),\n"
            + "fabrika ağındaki Windows sunucusu için http://192.168.x.x:8790 adresini girin.");
        final EditText girdi = new EditText(this);
        girdi.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        girdi.setHint("https://script.google.com/macros/s/…/exec");
        girdi.setText(ayar.getString("adres", BuildConfig.VARSAYILAN_ADRES));
        kutu.addView(aciklama);
        kutu.addView(girdi);
        AlertDialog.Builder b = new AlertDialog.Builder(this)
            .setTitle("Sunucu adresi")
            .setView(kutu)
            .setCancelable(!zorunlu)
            .setPositiveButton("Kaydet ve aç", (d, w) -> {
                String adres = girdi.getText().toString().trim();
                if (adres.isEmpty()) { adresSor(zorunlu); return; }
                if (!adres.startsWith("http://") && !adres.startsWith("https://")) {
                    adres = (adres.contains("script.google.com") ? "https://" : "http://") + adres;
                }
                ayar.edit().putString("adres", adres).apply();
                hataGosteriliyor = false;
                web.clearHistory();
                web.loadUrl(adres);
            });
        if (!zorunlu) b.setNegativeButton("Vazgeç", null);
        else b.setNegativeButton("Çık", (d, w) -> finish());
        b.show();
    }
}
