package kr.ysd.carlauncher;

import android.view.MotionEvent;
import android.view.Surface;

interface IMapDisplay {
    // 16777114는 Shizuku가 서비스를 끝낼 때 부르는 정해진 번호다.
    void destroy() = 16777114;
    void show(in Surface surface, int width, int height, int dpi) = 1;
    void hide() = 2;
    String open(String component) = 3;
    oneway void touch(in MotionEvent event) = 4;
    oneway void back() = 5;
}
