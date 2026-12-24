package com.axellaja.bukukas;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// Menggantikan MainActivity bawaan Capacitor supaya plugin Buku Kas ikut didaftarkan.
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BukuKasPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
