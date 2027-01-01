package kr.ysd.carlauncher

import android.content.Context
import android.content.Intent
import android.widget.Toast

fun Context.openSafely(intent: Intent) {
    try {
        startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: RuntimeException) {
        Toast.makeText(this, "이 화면을 열 수 없습니다", Toast.LENGTH_LONG).show()
    }
}
