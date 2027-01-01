package kr.ysd.carlauncher

import android.content.AttributionSource
import android.content.Context
import android.content.ContextWrapper
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.hardware.input.InputManager
import android.os.Build
import android.view.InputEvent
import android.view.MotionEvent
import android.view.Surface
import kotlin.system.exitProcess

/**
 * Shizuku가 셸 권한으로 따로 실행하는 서비스.
 * 다른 앱을 담는 가상 화면 만들기와 터치 전달은 일반 앱 권한으로 할 수 없다.
 */
class MapDisplayService(private val context: Context) : IMapDisplay.Stub() {

    private var display: VirtualDisplay? = null
    private val displayId get() = display?.display?.displayId ?: -1

    override fun show(surface: Surface, width: Int, height: Int, dpi: Int) {
        val current = display
        if (current == null) {
            display = create(surface, width, height, dpi)
        } else {
            current.resize(width, height, dpi)
            current.surface = surface
        }
    }

    override fun hide() {
        display?.surface = null
    }

    /** 성공하면 null, 실패하면 이유를 돌려준다. */
    override fun open(component: String): String? {
        if (displayId < 0) return "가상 화면이 없습니다"
        val output = run(
            "am", "start", "--display", "$displayId", "--windowingMode", "1",
            "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER",
            "-n", component
        )
        return output.lines().firstOrNull { it.startsWith("Error") || "Exception" in it }
    }

    override fun touch(event: MotionEvent) {
        if (displayId < 0) return
        InputEvent::class.java.getMethod("setDisplayId", Int::class.javaPrimitiveType)
            .invoke(event, displayId)
        injectMethod.invoke(inputManager, event, 0)
    }

    override fun back() {
        if (displayId >= 0) run("input", "-d", "$displayId", "keyevent", "4")
    }

    override fun destroy() {
        display?.release()
        exitProcess(0)
    }

    private fun create(surface: Surface, width: Int, height: Int, dpi: Int): VirtualDisplay {
        val manager = DisplayManager::class.java.getDeclaredConstructor(Context::class.java)
            .apply { isAccessible = true }
            .newInstance(ShellContext(context))
        fun make(flags: Int) =
            manager.createVirtualDisplay("CarLauncherMap", width, height, dpi, surface, flags)
        return try {
            make(FLAGS or FLAG_TRUSTED)
        } catch (e: SecurityException) {
            make(FLAGS)
        }
    }

    private val inputManager: Any by lazy {
        InputManager::class.java.getDeclaredMethod("getInstance").invoke(null)!!
    }

    private val injectMethod by lazy {
        InputManager::class.java.getMethod(
            "injectInputEvent", InputEvent::class.java, Int::class.javaPrimitiveType
        )
    }

    private fun run(vararg command: String): String {
        val process = ProcessBuilder(*command).redirectErrorStream(true).start()
        val output = process.inputStream.bufferedReader().readText()
        process.waitFor()
        return output
    }

    /** 가상 화면을 만들 때 시스템이 호출자의 패키지 이름과 권한 주체가 맞는지 검사한다. */
    private class ShellContext(base: Context) : ContextWrapper(base) {
        override fun getPackageName() = SHELL
        override fun getOpPackageName() = SHELL
        override fun getAttributionSource(): AttributionSource =
            if (Build.VERSION.SDK_INT >= 31) {
                AttributionSource.Builder(android.os.Process.myUid()).setPackageName(SHELL).build()
            } else {
                super.getAttributionSource()
            }
    }

    private companion object {
        const val SHELL = "com.android.shell"
        const val FLAG_SUPPORTS_TOUCH = 1 shl 6
        const val FLAG_TRUSTED = 1 shl 10
        const val FLAGS = DisplayManager.VIRTUAL_DISPLAY_FLAG_PUBLIC or
            DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY or FLAG_SUPPORTS_TOUCH
    }
}
