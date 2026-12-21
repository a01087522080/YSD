package com.ysd.floatingclock

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs

/**
 * 다른 앱 위에 시계와 메모를 띄워 두는 포그라운드 서비스.
 * 설정이 바뀌면 SharedPreferences 리스너로 즉시 다시 그린다.
 */
class OverlayService : Service(), SharedPreferences.OnSharedPreferenceChangeListener {

    private lateinit var windowManager: WindowManager
    private lateinit var prefs: SharedPreferences
    private var overlay: View? = null
    private lateinit var params: WindowManager.LayoutParams
    private lateinit var clockText: TextView
    private lateinit var dateText: TextView
    private lateinit var memoText: TextView

    private val handler = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            updateTime()
            // 다음 초(또는 분) 경계에 맞춰 다시 실행
            val now = System.currentTimeMillis()
            val period = if (prefs.getBoolean(Prefs.SHOW_SECONDS, true)) 1000L else 60_000L
            handler.postDelayed(this, period - (now % period))
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        prefs = Prefs.get(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            prefs.edit().putBoolean(Prefs.ENABLED, false).apply()
            stopSelf()
            return START_NOT_STICKY
        }
        startInForeground()
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (overlay == null) {
            showOverlay()
            prefs.registerOnSharedPreferenceChangeListener(this)
        }
        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(tick)
        prefs.unregisterOnSharedPreferenceChangeListener(this)
        overlay?.let { windowManager.removeView(it) }
        overlay = null
        super.onDestroy()
    }

    private fun startInForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, getString(R.string.notif_channel), NotificationManager.IMPORTANCE_MIN)
        )
        val openIntent = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val stopIntent = PendingIntent.getService(
            this, 1, Intent(this, OverlayService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(getString(R.string.notif_title))
            .setContentText(getString(R.string.notif_text))
            .setContentIntent(openIntent)
            .addAction(0, getString(R.string.notif_stop), stopIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .build()
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
    }

    @SuppressLint("InflateParams")
    private fun showOverlay() {
        val view = LayoutInflater.from(this).inflate(R.layout.overlay_clock, null)
        clockText = view.findViewById(R.id.clockText)
        dateText = view.findViewById(R.id.dateText)
        memoText = view.findViewById(R.id.memoText)

        params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            // 상태바·노치 영역까지 올라갈 수 있도록 시스템 바 여백을 두지 않는다
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                fitInsetsTypes = 0
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
            x = prefs.getInt(Prefs.POS_X, Prefs.DEFAULT_POS_X)
            y = prefs.getInt(Prefs.POS_Y, Prefs.DEFAULT_POS_Y)
        }

        attachDrag(view)
        // 크기가 바뀔 때마다 저장해 두면 설정 화면의 이동 버튼도 끝까지 정확히 움직인다
        view.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
            val e = prefs.edit()
            var changed = false
            fun put(key: String, value: Int) {
                if (prefs.getInt(key, -1) != value) {
                    e.putInt(key, value)
                    changed = true
                }
            }
            put(Prefs.OVERLAY_W, v.width)
            put(Prefs.OVERLAY_H, v.height)
            put(Prefs.OVERLAY_PAD_X, v.paddingLeft)
            put(Prefs.OVERLAY_PAD_Y, v.paddingTop)
            if (changed) e.apply()
        }
        windowManager.addView(view, params)
        overlay = view
        applyStyle()
        handler.post(tick)
    }

    /** 오버레이를 손가락으로 끌어 옮기고, 놓으면 위치를 저장한다. */
    @SuppressLint("ClickableViewAccessibility")
    private fun attachDrag(view: View) {
        var startX = 0
        var startY = 0
        var touchX = 0f
        var touchY = 0f
        var moved = false
        view.setOnTouchListener { v, event ->
            if (prefs.getBoolean(Prefs.LOCKED, false)) return@setOnTouchListener false
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    startX = params.x
                    startY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = event.rawX - touchX
                    val dy = event.rawY - touchY
                    if (abs(dx) > 4 || abs(dy) > 4) moved = true
                    val pos = Prefs.clampPosition(this, startX + dx.toInt(), startY + dy.toInt())
                    params.x = pos.x
                    params.y = pos.y
                    windowManager.updateViewLayout(v, params)
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (moved) {
                        prefs.edit()
                            .putInt(Prefs.POS_X, params.x)
                            .putInt(Prefs.POS_Y, params.y)
                            .apply()
                    }
                    true
                }
                else -> false
            }
        }
    }

    override fun onSharedPreferenceChanged(sp: SharedPreferences?, key: String?) {
        if (overlay == null) return
        when (key) {
            Prefs.POS_X, Prefs.POS_Y -> {
                val x = prefs.getInt(Prefs.POS_X, Prefs.DEFAULT_POS_X)
                val y = prefs.getInt(Prefs.POS_Y, Prefs.DEFAULT_POS_Y)
                if (x != params.x || y != params.y) {
                    params.x = x
                    params.y = y
                    windowManager.updateViewLayout(overlay, params)
                }
            }
            Prefs.SHOW_SECONDS -> {
                handler.removeCallbacks(tick)
                handler.post(tick)
            }
            Prefs.ENABLED, Prefs.OVERLAY_W, Prefs.OVERLAY_H, Prefs.OVERLAY_PAD_X, Prefs.OVERLAY_PAD_Y -> Unit
            else -> applyStyle()
        }
    }

    private fun applyStyle() {
        val size = prefs.getInt(Prefs.TEXT_SIZE, Prefs.DEFAULT_TEXT_SIZE).toFloat()
        val color = prefs.getInt(Prefs.TEXT_COLOR, Color.WHITE)
        val shadow = prefs.getBoolean(Prefs.SHADOW, true)
        val shadowColor = if (isLight(color)) 0xCC000000.toInt() else 0xCCFFFFFF.toInt()

        listOf(clockText to size, dateText to size * 0.6f, memoText to size * 0.75f).forEach { (tv, sp) ->
            tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
            tv.setTextColor(color)
            if (shadow) tv.setShadowLayer(4f, 0f, 0f, shadowColor) else tv.setShadowLayer(0f, 0f, 0f, 0)
        }

        val opacity = prefs.getInt(Prefs.BG_OPACITY, 0)
        val bgBase = if (isLight(color)) Color.BLACK else Color.WHITE
        val alpha = (opacity * 255 / 100)
        (overlay?.background?.mutate() as? GradientDrawable)
            ?.setColor(Color.argb(alpha, Color.red(bgBase), Color.green(bgBase), Color.blue(bgBase)))

        clockText.visibility = if (prefs.getBoolean(Prefs.SHOW_CLOCK, true)) View.VISIBLE else View.GONE
        dateText.visibility = if (prefs.getBoolean(Prefs.SHOW_DATE, false)) View.VISIBLE else View.GONE
        val memo = prefs.getString(Prefs.MEMO, "").orEmpty().trim()
        memoText.text = memo
        memoText.visibility = if (memo.isEmpty()) View.GONE else View.VISIBLE
        updateTime()
    }

    private fun updateTime() {
        val now = Date()
        val seconds = prefs.getBoolean(Prefs.SHOW_SECONDS, true)
        val h24 = prefs.getBoolean(Prefs.USE_24H, true)
        val pattern = when {
            h24 && seconds -> "HH:mm:ss"
            h24 -> "HH:mm"
            seconds -> "a h:mm:ss"
            else -> "a h:mm"
        }
        clockText.text = SimpleDateFormat(pattern, Locale.KOREA).format(now)
        dateText.text = SimpleDateFormat("M월 d일 (E)", Locale.KOREA).format(now)
    }

    private fun isLight(color: Int): Boolean {
        val lum = 0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color)
        return lum > 140
    }

    companion object {
        private const val CHANNEL_ID = "overlay"
        private const val NOTIFICATION_ID = 1
        const val ACTION_STOP = "com.ysd.floatingclock.STOP"

        fun start(context: Context) {
            context.startForegroundService(Intent(context, OverlayService::class.java))
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, OverlayService::class.java))
        }
    }
}
