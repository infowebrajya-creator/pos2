package com.webrajya.invoice;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "ThermalPrinter")
public class ThermalPrinterPlugin extends Plugin {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void printTcp(PluginCall call) {
        String host = call.getString("host", "").trim();
        int port = call.getInt("port", 9100);
        String b64 = call.getString("escposBase64", "");

        if (host.isEmpty() || b64.isEmpty()) {
            call.reject("Missing host or escposBase64");
            return;
        }

        executor.execute(() -> {
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(host, port), 4000);
                socket.setSoTimeout(5000);
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                OutputStream out = socket.getOutputStream();
                out.write(bytes);
                out.flush();
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("TCP Print failed: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void listBluetoothPrinters(PluginCall call) {
        try {
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null) {
                call.reject("Bluetooth not supported on this device");
                return;
            }
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            JSArray list = new JSArray();
            if (bonded != null) {
                for (BluetoothDevice device : bonded) {
                    JSObject obj = new JSObject();
                    obj.put("name", device.getName() != null ? device.getName() : "Unknown Printer");
                    obj.put("address", device.getAddress());
                    list.put(obj);
                }
            }
            JSObject ret = new JSObject();
            ret.put("devices", list);
            call.resolve(ret);
        } catch (SecurityException se) {
            call.reject("Bluetooth permission required: " + se.getMessage(), se);
        } catch (Exception e) {
            call.reject("Bluetooth error: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void printBluetooth(PluginCall call) {
        String address = call.getString("address", "").trim();
        String b64 = call.getString("escposBase64", "");

        if (address.isEmpty() || b64.isEmpty()) {
            call.reject("Missing Bluetooth address or escposBase64");
            return;
        }

        executor.execute(() -> {
            BluetoothSocket socket = null;
            try {
                BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
                if (adapter == null) {
                    call.reject("Bluetooth not supported");
                    return;
                }
                BluetoothDevice device = adapter.getRemoteDevice(address);
                socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                adapter.cancelDiscovery();
                socket.connect();
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                OutputStream out = socket.getOutputStream();
                out.write(bytes);
                out.flush();
                Thread.sleep(250);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Bluetooth print failed: " + e.getMessage(), e);
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        });
    }
}
