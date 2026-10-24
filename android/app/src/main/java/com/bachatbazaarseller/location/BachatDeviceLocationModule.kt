package com.bachatbazaarseller.location

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class BachatDeviceLocationModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "BachatDeviceLocation"

    @ReactMethod
    fun getCurrentPosition(promise: Promise) {
        val fineGranted =
            ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_FINE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
        val coarseGranted =
            ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_COARSE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED

        if (!fineGranted && !coarseGranted) {
            promise.reject("PERMISSION_DENIED", "Location permission not granted")
            return
        }

        val locationManager =
            reactContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager

        if (locationManager == null) {
            promise.reject("LOCATION_UNAVAILABLE", "Location service unavailable")
            return
        }

        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
        )

        val location = providers
            .mapNotNull { provider ->
                runCatching { locationManager.getLastKnownLocation(provider) }.getOrNull()
            }
            .maxByOrNull { it.time }

        if (location == null) {
            promise.reject("LOCATION_UNAVAILABLE", "Unable to get current location")
            return
        }

        val result = Arguments.createMap().apply {
            putDouble("latitude", location.latitude)
            putDouble("longitude", location.longitude)
        }
        promise.resolve(result)
    }
}
