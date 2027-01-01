package kr.ysd.carlauncher

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.view.Gravity
import android.view.View
import android.view.WindowManager

/**
 * 작은 창 오른쪽 위의 최대화·닫기 버튼을 가린다.
 * 시스템이 지도 앱 안에 그리는 버튼이라 없앨 수는 없다. 터치도 막아 실수로 지도가 닫히지 않게 한다.
 */
class CaptionCover(private val context: Context) {
    private val windowManager =
        context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private var root: View? = null

    fun show(map: Rect) {
        hide()
        val width = dp(WIDTH_DP)
        val radius = dp(14).toFloat()
        val view = View(context).apply {
            background = GradientDrawable().apply {
                setColor(Color.BLACK)
                cornerRadii = floatArrayOf(0f, 0f, 0f, 0f, 0f, 0f, radius, radius)
            }
            isClickable = true
        }
        val params = WindowManager.LayoutParams(
            width,
            dp(HEIGHT_DP),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = map.right - width
            y = map.top
            if (Build.VERSION.SDK_INT >= 30) fitInsetsTypes = 0
        }
        windowManager.addView(view, params)
        root = view
    }

    fun hide() {
        root?.let { windowManager.removeView(it) }
        root = null
    }

    private fun dp(value: Int) = (value * context.resources.displayMetrics.density).toInt()

    private companion object {
        // 닫기 버튼이 네이버지도의 마이크 버튼과 겹쳐 있어, 반만 잘려 보이지 않도록 함께 덮는 크기다.
        const val WIDTH_DP = 76
        const val HEIGHT_DP = 54
    }
}
