package kr.ysd.carlauncher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.RemoteException
import android.util.Log
import android.view.InputDevice
import android.view.MotionEvent
import android.view.Surface
import rikka.shizuku.Shizuku
import java.util.concurrent.Executors

/** Shizuku 연결을 관리하고, 연결되면 지도를 런처 안의 화면에 그리게 한다. */
object MapHost {
    private const val SHIZUKU = "moe.shizuku.privileged.api"
    private const val SERVICE_VERSION = 5
    private const val REQUEST_CODE = 1

    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private var service: IMapDisplay? = null
    private var started = false
    private lateinit var args: Shizuku.UserServiceArgs

    /** 끼워 넣기가 가능해지거나 불가능해질 때 불린다. */
    var onReadyChanged: (() -> Unit)? = null
    val isReady get() = service != null

    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, binder: IBinder) {
            main.post {
                service = IMapDisplay.Stub.asInterface(binder)
                onReadyChanged?.invoke()
            }
        }

        override fun onServiceDisconnected(name: ComponentName) = lost()
    }

    fun start(context: Context) {
        if (started) return
        started = true
        args = Shizuku.UserServiceArgs(ComponentName(context, MapDisplayService::class.java))
            .daemon(false)
            .processNameSuffix("map")
            .version(SERVICE_VERSION)
        Shizuku.addRequestPermissionResultListener { _, result ->
            if (result == PackageManager.PERMISSION_GRANTED) main.post { bind() }
        }
        Shizuku.addBinderDeadListener { lost() }
        Shizuku.addBinderReceivedListenerSticky { main.post { bind() } }
    }

    private fun bind() {
        if (service != null || !hasPermission()) return
        Shizuku.bindUserService(args, connection)
    }

    private fun lost() {
        main.post {
            if (service == null) return@post
            service = null
            onReadyChanged?.invoke()
        }
    }

    private fun hasPermission() = Shizuku.pingBinder() && !Shizuku.isPreV11() &&
        Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED

    /** 사용자가 켜야 할 다음 단계로 안내한다. */
    fun setUp(context: Context) {
        val app = context.packageManager.getLaunchIntentForPackage(SHIZUKU)
        when {
            app == null -> context.openSafely(
                Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$SHIZUKU"))
            )
            !Shizuku.pingBinder() -> context.openSafely(app)
            hasPermission() -> bind()
            Shizuku.shouldShowRequestPermissionRationale() -> context.openSafely(app)
            else -> Shizuku.requestPermission(REQUEST_CODE)
        }
    }

    fun show(surface: Surface, width: Int, height: Int, dpi: Int) =
        call { it.show(surface, width, height, dpi) }

    // 화면이 사라지기 전에 끝나야 하므로 기다린다.
    fun hide() {
        call { it.hide() }?.get()
    }

    fun open(component: ComponentName, onError: (String) -> Unit) {
        call { service ->
            service.open(component.flattenToString())?.let { main.post { onError(it) } }
        }
    }

    fun back() {
        call { it.back() }
    }

    fun touch(event: MotionEvent) {
        val target = service ?: return
        val count = event.pointerCount
        val properties = Array(count) { index ->
            MotionEvent.PointerProperties().also { event.getPointerProperties(index, it) }
        }
        val coords = Array(count) { index ->
            MotionEvent.PointerCoords().also {
                event.getPointerCoords(index, it)
                it.x = event.getX(index)
                it.y = event.getY(index)
            }
        }
        val copy = MotionEvent.obtain(
            event.downTime, event.eventTime, event.action, count, properties, coords,
            event.metaState, event.buttonState, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0
        )
        try {
            target.touch(copy)
        } catch (e: RemoteException) {
            Log.w("CarLauncher", "touch failed", e)
        }
        copy.recycle()
    }

    private fun call(block: (IMapDisplay) -> Unit) = service?.let { target ->
        worker.submit {
            try {
                block(target)
            } catch (e: Exception) {
                Log.w("CarLauncher", "map display call failed", e)
            }
        }
    }
}
