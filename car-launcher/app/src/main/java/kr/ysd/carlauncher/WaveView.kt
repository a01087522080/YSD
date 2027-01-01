package kr.ysd.carlauncher

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.view.View
import kotlin.math.PI
import kotlin.math.sin

/** 하단 바 위의 물결선. 운전 중 시선을 끌지 않도록 움직이지 않는다. */
class WaveView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.5f
    }

    override fun onDraw(canvas: Canvas) {
        val middle = height / 2f
        for (line in 0 until 3) {
            paint.color = Color.argb(220 - line * 65, 205, 225, 235)
            val path = Path().apply { moveTo(0f, middle) }
            var x = 0f
            while (x <= width) {
                val t = x / width
                // 양 끝은 가늘게 모이고 가운데가 출렁이게 한다.
                val swell = sin(t * PI) * (middle - 2)
                val y = middle + swell * sin(t * PI * (6 + line * 1.5) + line * 1.1)
                path.lineTo(x, y.toFloat())
                x += 4f
            }
            canvas.drawPath(path, paint)
        }
    }
}
