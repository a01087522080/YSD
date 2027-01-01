package kr.ysd.carlauncher

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout

/** ② 방식: 전체 화면 지도 위 오른쪽에 얹는 패널. */
object SidePanel {
    private var panel: View? = null

    fun show(context: Context, width: Int) {
        hide()
        val view = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.BLACK)
            addView(MainActivity.clock(context))
            addView(Button(context).apply {
                text = "런처로"
                setOnClickListener {
                    context.startActivity(
                        Intent(context, MainActivity::class.java)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                }
            })
        }
        val params = WindowManager.LayoutParams(
            width,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.OPAQUE
        ).apply { gravity = Gravity.END or Gravity.TOP }
        windowManager(context).addView(view, params)
        panel = view
    }

    fun hide() {
        val view = panel ?: return
        windowManager(view.context).removeView(view)
        panel = null
    }

    private fun windowManager(context: Context) =
        context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
}
