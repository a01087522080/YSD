package com.ysd.floatingclock

import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color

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
}
