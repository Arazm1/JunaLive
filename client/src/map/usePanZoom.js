import { useCallback, useEffect, useRef, useState } from "react";

const MIN_W = 250;
const MAX_W = 2800;
const DRAG_THRESHOLD = 4; // px before a press becomes a pan (keeps clicks working)
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 30;
const DOUBLE_TAP_ZOOM = 0.5; // halve the visible width

/**
 * Pan (drag) and zoom (wheel / pinch / double-tap / buttons) by changing the SVG viewBox.
 * Returns the viewBox string, handlers to spread on the <svg>, zoom controls and
 * unitsPerPx (map units per screen pixel, for keeping things a minimum on-screen size).
 */
export function usePanZoom(svgRef, initialView) {
    const [view, setView] = useState(initialView);
    const [dragging, setDragging] = useState(false);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const pointers = useRef(new Map()); // pointerId -> {x, y}
    const gesture = useRef(null);
    const moved = useRef(false);
    const lastTap = useRef(null); // {t, x, y}

    useEffect(() => {
        const svg = svgRef.current;
        const ro = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            setSize({ w: width, h: height });
        });
        ro.observe(svg);
        return () => ro.disconnect();
    }, [svgRef]);

    // preserveAspectRatio "meet": the tighter axis decides the scale
    const unitsPerPx = size.w && size.h ? Math.max(view.w / size.w, view.h / size.h) : 1;

    // client px -> SVG user units, for the viewBox currently on screen
    const toSvg = useCallback((cx, cy) => {
        const svg = svgRef.current;
        const pt = svg.createSVGPoint();
        pt.x = cx;
        pt.y = cy;
        const p = pt.matrixTransform(svg.getScreenCTM().inverse());
        return [p.x, p.y];
    }, [svgRef]);

    const zoomAt = (v, [px, py], k) => {
        const w = Math.min(MAX_W, Math.max(MIN_W, v.w * k));
        const f = w / v.w;
        return { x: px - (px - v.x) * f, y: py - (py - v.y) * f, w, h: v.h * f };
    };

    // Wheel needs a non-passive native listener to stop the page from scrolling
    useEffect(() => {
        const svg = svgRef.current;
        const onWheel = (e) => {
            e.preventDefault();
            const at = toSvg(e.clientX, e.clientY);
            setView((v) => zoomAt(v, at, Math.exp(e.deltaY * 0.0015)));
        };
        svg.addEventListener("wheel", onWheel, { passive: false });
        return () => svg.removeEventListener("wheel", onWheel);
    }, [svgRef, toSvg]);

    const startGesture = () => {
        const pts = [...pointers.current.values()];
        const ctm = svgRef.current.getScreenCTM();
        if (pts.length === 1) {
            gesture.current = { type: "pan", start: pts[0], view, scale: 1 / ctm.a };
        } else if (pts.length === 2) {
            const mid = [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2];
            gesture.current = {
                type: "pinch",
                dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
                mid,
                anchor: toSvg(...mid),
                view,
                scale: 1 / ctm.a,
            };
        } else {
            gesture.current = null;
        }
    };

    const onPointerDown = (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        if (pointers.current.size === 0) moved.current = false;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        startGesture();
    };

    const onPointerMove = (e) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const g = gesture.current;
        if (!g) return;

        if (g.type === "pan") {
            const dx = e.clientX - g.start.x, dy = e.clientY - g.start.y;
            if (!moved.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
            if (!moved.current) {
                moved.current = true;
                setDragging(true);
                svgRef.current.setPointerCapture(e.pointerId);
            }
            setView({ ...g.view, x: g.view.x - dx * g.scale, y: g.view.y - dy * g.scale });
        } else {
            moved.current = true;
            const pts = [...pointers.current.values()];
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
            const mid = [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2];
            const zoomed = zoomAt(g.view, g.anchor, g.dist / dist);
            const s = g.scale * (zoomed.w / g.view.w);
            setView({ ...zoomed, x: zoomed.x - (mid[0] - g.mid[0]) * s, y: zoomed.y - (mid[1] - g.mid[1]) * s });
        }
    };

    const detectDoubleTap = (e) => {
        const now = performance.now();
        const prev = lastTap.current;
        if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < DOUBLE_TAP_PX) {
            lastTap.current = null;
            const at = toSvg(e.clientX, e.clientY);
            setView((v) => zoomAt(v, at, DOUBLE_TAP_ZOOM));
        } else {
            lastTap.current = { t: now, x: e.clientX, y: e.clientY };
        }
    };

    const onPointerUp = (e) => {
        const wasTap = pointers.current.size === 1 && !moved.current;
        pointers.current.delete(e.pointerId);
        if (pointers.current.size === 0) setDragging(false);
        if (wasTap && e.type === "pointerup") detectDoubleTap(e);
        else lastTap.current = null;
        startGesture(); // continue with the remaining finger, if any
    };

    // Swallow the click that ends a drag, so stations/trains aren't opened by accident
    const onClickCapture = (e) => {
        if (moved.current) {
            e.preventDefault();
            e.stopPropagation();
            moved.current = false;
        }
    };

    const zoomBy = (k) =>
        setView((v) => zoomAt(v, [v.x + v.w / 2, v.y + v.h / 2], k));

    return {
        viewBox: `${view.x} ${view.y} ${view.w} ${view.h}`,
        unitsPerPx,
        dragging,
        handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClickCapture },
        zoomIn: () => zoomBy(1 / 1.4),
        zoomOut: () => zoomBy(1.4),
        reset: () => setView(initialView),
    };
}
