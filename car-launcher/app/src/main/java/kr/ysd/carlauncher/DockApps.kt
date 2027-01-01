package kr.ysd.carlauncher

import android.content.Context

const val NAVER_MAP = "com.nhn.android.nmap"

/** 하단 바에 놓을 앱 목록(패키지 이름)을 저장한다. */
class DockApps(private val context: Context) {
    private val prefs = context.getSharedPreferences("dock", Context.MODE_PRIVATE)

    fun load(): List<String> {
        val saved = prefs.getString(KEY, null)
        val apps = saved?.split(',')?.filter { it.isNotEmpty() } ?: DEFAULTS
        return apps.filter { context.packageManager.getLaunchIntentForPackage(it) != null }
    }

    /** slot이 목록 끝이면 추가하고, 아니면 그 자리를 바꾼다. */
    fun set(slot: Int, packageName: String) {
        val apps = load().toMutableList()
        if (slot < apps.size) apps[slot] = packageName else apps.add(packageName)
        save(apps.distinct())
    }

    fun remove(slot: Int) = save(load().filterIndexed { index, _ -> index != slot })

    private fun save(apps: List<String>) =
        prefs.edit().putString(KEY, apps.joinToString(",")).apply()

    companion object {
        const val MAX = 6
        private const val KEY = "apps"
        private val DEFAULTS = listOf(
            NAVER_MAP,
            "com.google.android.apps.youtube.music",
            "com.google.android.youtube",
            "com.skt.tmap.ku",
            "com.android.settings"
        )
    }
}
