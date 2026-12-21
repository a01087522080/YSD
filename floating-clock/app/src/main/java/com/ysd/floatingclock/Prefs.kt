package com.ysd.floatingclock

import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.Point
import android.os.Build
import android.view.WindowManager

/** 앱 설정. 설정 화면과 오버레이 서비스가 같은 SharedPreferences를 공유한다. */
object Prefs {
    const val FILE = "floating_clock"

    const val ENABLED = "enabled"
    const val SHOW_CLOCK = "show_clock"
    const val SHOW_SECONDS = "show_seconds"
    const val USE_24H = "use_24h"
    const val SHOW_DATE = "show_date"
    const val MEMO = "memo"
    const val TEXT_SIZE = "text_size"
    const val TEXT_COLOR = "text_color"
    const val BG_OPACITY = "bg_opacity"
    const val SHADOW = "shadow"
    const val LOCKED = "locked"
    const val POS_X = "pos_x"
    const val POS_Y = "pos_y"

    // 오버레이가 그려진 실제 크기와 안쪽 여백(px). 이동 범위 계산에 쓴다.
    const val OVERLAY_W = "overlay_w"
    const val OVERLAY_H = "overlay_h"
    const val OVERLAY_PAD_X = "overlay_pad_x"
    const val OVERLAY_PAD_Y = "overlay_pad_y"

    const val DEFAULT_TEXT_SIZE = 22
    const val DEFAULT_POS_X = 40
    const val DEFAULT_POS_Y = 200

    /** 글자 색 선택지 (흰색, 검정, 노랑, 빨강, 초록, 하늘, 분홍, 주황). */
    val COLORS = intArrayOf(
        Color.WHITE,
        Color.BLACK,
        0xFFFFEB3B.toInt(),
        0xFFF44336.toInt(),
        0xFF4CAF50.toInt(),
        0xFF29B6F6.toInt(),
        0xFFF06292.toInt(),
        0xFFFF9800.toInt(),
    )

    fun get(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    /** 상태바·내비게이션바를 포함한 화면 전체 크기(px). 현재 회전 방향 기준. */
    fun screenSize(context: Context): Point {
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val b = wm.maximumWindowMetrics.bounds
            Point(b.width(), b.height())
        } else {
            val p = Point()
            @Suppress("DEPRECATION")
            wm.defaultDisplay.getRealSize(p)
            p
        }
    }

    /**
     * 오버레이 글자가 화면 맨 끝에 닿을 때까지 움직일 수 있게 위치를 제한한다.
     * 안쪽 여백만큼은 화면 밖으로 나갈 수 있어서 글자가 가장자리에 딱 붙는다.
     */
    fun clampPosition(context: Context, x: Int, y: Int): Point {
        val prefs = get(context)
        val screen = screenSize(context)
        val w = prefs.getInt(OVERLAY_W, 0)
        val h = prefs.getInt(OVERLAY_H, 0)
        val padX = prefs.getInt(OVERLAY_PAD_X, 0)
        val padY = prefs.getInt(OVERLAY_PAD_Y, 0)
        val minX = -padX
        val minY = -padY
        val maxX = (screen.x - w + padX).coerceAtLeast(minX)
        val maxY = (screen.y - h + padY).coerceAtLeast(minY)
        return Point(x.coerceIn(minX, maxX), y.coerceIn(minY, maxY))
    }
}
