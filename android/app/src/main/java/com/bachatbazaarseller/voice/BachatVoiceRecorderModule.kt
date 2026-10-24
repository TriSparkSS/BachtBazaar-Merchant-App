package com.bachatbazaarseller.voice

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File

class BachatVoiceRecorderModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    private var mediaRecorder: MediaRecorder? = null
    private var mediaPlayer: MediaPlayer? = null
    private var outputPath: String = ""

    override fun getName(): String = "BachatVoiceRecorder"

    private fun hasMicPermission(): Boolean =
        ContextCompat.checkSelfPermission(reactContext, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED

    private fun releaseRecorder() {
        mediaRecorder?.apply {
            try {
                release()
            } catch (_: Exception) {
                // ignore release errors
            }
        }
        mediaRecorder = null
    }

    private fun stopPlaybackInternal() {
        mediaPlayer?.apply {
            try {
                if (isPlaying) {
                    stop()
                }
                release()
            } catch (_: Exception) {
                // ignore release errors
            }
        }
        mediaPlayer = null
    }

    @ReactMethod
    fun startRecording(promise: Promise) {
        if (!hasMicPermission()) {
            promise.reject("PERMISSION_DENIED", "Microphone permission is required.")
            return
        }

        if (mediaRecorder != null) {
            promise.reject("ALREADY_RECORDING", "Recording is already in progress.")
            return
        }

        stopPlaybackInternal()
        releaseRecorder()

        try {
            val file = File(reactContext.cacheDir, "journal-voice-${System.currentTimeMillis()}.m4a")
            outputPath = file.absolutePath

            val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(reactContext)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }

            recorder.setAudioSource(MediaRecorder.AudioSource.MIC)
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            recorder.setAudioEncodingBitRate(128000)
            recorder.setAudioSamplingRate(44100)
            recorder.setOutputFile(outputPath)
            recorder.prepare()
            recorder.start()

            mediaRecorder = recorder
            promise.resolve("file://$outputPath")
        } catch (error: Exception) {
            releaseRecorder()
            outputPath = ""
            promise.reject("START_FAILED", error.message ?: "Could not start recording.")
        }
    }

    @ReactMethod
    fun stopRecording(promise: Promise) {
        val recorder = mediaRecorder
        if (recorder == null) {
            promise.reject("NOT_RECORDING", "No active recording.")
            return
        }

        mediaRecorder = null

        try {
            recorder.stop()
            recorder.release()
        } catch (error: Exception) {
            try {
                recorder.release()
            } catch (_: Exception) {
                // ignore release errors
            }
        }

        val file = File(outputPath)
        if (!file.exists() || file.length() < 64) {
            file.delete()
            outputPath = ""
            promise.reject("NO_AUDIO", "No audio was captured. Please try again.")
            return
        }

        val uri = "file://${file.absolutePath}"
        promise.resolve(uri)
    }

    @ReactMethod
    fun cancelRecording(promise: Promise) {
        val recorder = mediaRecorder
        mediaRecorder = null

        if (recorder != null) {
            try {
                recorder.stop()
            } catch (_: Exception) {
                // ignore stop errors during cancel
            }
            try {
                recorder.release()
            } catch (_: Exception) {
                // ignore release errors
            }
        }

        if (outputPath.isNotEmpty()) {
            File(outputPath).delete()
        }
        outputPath = ""
        promise.resolve(true)
    }

    private fun emitPlaybackFinished() {
        if (reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("BachatVoicePlaybackFinished", null)
        }
    }

    @ReactMethod
    fun startPlayback(uri: String, promise: Promise) {
        stopPlaybackInternal()

        try {
            val path = uri.removePrefix("file://")
            val player = MediaPlayer()
            player.setDataSource(path)
            player.prepare()
            player.setOnCompletionListener {
                stopPlaybackInternal()
                emitPlaybackFinished()
            }
            player.start()
            mediaPlayer = player
            promise.resolve(true)
        } catch (error: Exception) {
            stopPlaybackInternal()
            promise.reject("PLAYBACK_FAILED", error.message ?: "Could not play voice note.")
        }
    }

    @ReactMethod
    fun stopPlayback(promise: Promise) {
        stopPlaybackInternal()
        promise.resolve(true)
    }
}
