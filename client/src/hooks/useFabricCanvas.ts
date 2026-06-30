import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import * as fabric from "fabric";

// Mug zone configuration for full wrap-around design
export type MugZone = "left-wrap" | "front" | "right-wrap" | "back";

export interface MugZoneConfig {
  id: MugZone;
  label: string;
  startPercent: number; // 0-1 position on the panoramic canvas
  endPercent: number;
  color: string;
}

export const MUG_ZONES: MugZoneConfig[] = [
  {
    id: "left-wrap",
    label: "Left",
    startPercent: 0,
    endPercent: 0.25,
    color: "#f59e0b",
  },
  {
    id: "front",
    label: "Front",
    startPercent: 0.25,
    endPercent: 0.5,
    color: "#22c55e",
  },
  {
    id: "right-wrap",
    label: "Right",
    startPercent: 0.5,
    endPercent: 0.75,
    color: "#3b82f6",
  },
  {
    id: "back",
    label: "Back",
    startPercent: 0.75,
    endPercent: 1.0,
    color: "#a855f7",
  },
];

export interface UseFabricCanvasResult {
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  canvas: fabric.Canvas | null;
  addText: (
    text?: string,
    options?: Partial<fabric.ITextProps>,
  ) => fabric.IText | null;
  addImage: (
    file: File,
    options?: Partial<fabric.ImageProps>,
  ) => Promise<fabric.Image | null>;
  bringForward: () => boolean;
  sendBackward: () => boolean;
  bringToFront: () => boolean;
  sendToBack: () => boolean;
  exportDesignPng: () => Promise<{
    dataUrl: string;
    blob: Blob;
    width: number;
    height: number;
  } | null>;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  setMugMode: (enabled: boolean) => void;
  mugMode: boolean;
  activeZone: MugZone | null;
  setActiveZone: (zone: MugZone | null) => void;
  scrollToZone: (zone: MugZone) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  zoomLevel: number;
  isPanning: boolean;
}

type LayerHelpers = {
  bringForward: () => boolean;
  sendBackward: () => boolean;
  bringToFront: () => boolean;
  sendToBack: () => boolean;
};

interface HistoryState {
  canvasState: string;
  timestamp: number;
}

export const useFabricCanvas = (
  options?: Partial<fabric.CanvasOptions>,
): UseFabricCanvasResult => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvas, setCanvas] = useState<fabric.Canvas | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [mugMode, setMugModeState] = useState(false);
  const [activeZone, setActiveZone] = useState<MugZone | null>("front");
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<HistoryState[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const safeAreaRef = useRef<fabric.Rect | null>(null);
  const zoneGuidesRef = useRef<fabric.Line[]>([]);
  const zoneLabelsRef = useRef<fabric.Text[]>([]);
  const addTextRef =
    useRef<
      (
        text?: string,
        options?: Partial<fabric.ITextProps>,
      ) => fabric.IText | null
    >(null);
  const addImageRef =
    useRef<
      (
        file: File,
        options?: Partial<fabric.ImageProps>,
      ) => Promise<fabric.Image | null>
    >(null);
  const layerHelpers = useRef<LayerHelpers>({
    bringForward: () => false,
    sendBackward: () => false,
    bringToFront: () => false,
    sendToBack: () => false,
  });
  const guideRefs = useRef<{
    vertical: fabric.Line | null;
    horizontal: fabric.Line | null;
  }>({ vertical: null, horizontal: null });
  const clearGuidesRef = useRef<() => void>(() => {});

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });

  const initialOptions = useRef(options);

  useEffect(() => {
    if (!canvasRef.current) return;

    const instance = new fabric.Canvas(canvasRef.current, {
      preserveObjectStacking: true,
      selection: true,
      ...initialOptions.current,
    });

    setCanvas(instance);

    const saveToHistory = () => {
      if (historyIndexRef.current === historyRef.current.length - 1) {
        const newState: HistoryState = {
          canvasState: JSON.stringify(instance.toJSON()),
          timestamp: Date.now(),
        };
        historyRef.current = historyRef.current.slice(
          0,
          historyIndexRef.current + 1,
        );
        historyRef.current.push(newState);
        historyIndexRef.current = historyRef.current.length - 1;

        if (historyRef.current.length > 50) {
          historyRef.current.shift();
          historyIndexRef.current = historyRef.current.length - 1;
        }
      }
      setCanUndo(historyIndexRef.current > 0);
      setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
    };

    const updateSafeArea = () => {
      if (!safeAreaRef.current) return;
      const w = instance.getWidth();
      const h = instance.getHeight();
      const targetWidth = Math.max(200, w * 0.7);
      const targetHeight = Math.max(200, h * 0.7);

      safeAreaRef.current.set({
        width: targetWidth,
        height: targetHeight,
        left: (w - targetWidth) / 2,
        top: (h - targetHeight) / 2,
      });
      safeAreaRef.current.setCoords();
    };

    const ensureSafeArea = () => {
      if (safeAreaRef.current) return;
      const w = instance.getWidth();
      const h = instance.getHeight();
      const safeRect = new fabric.Rect({
        width: Math.max(200, w * 0.7),
        height: Math.max(200, h * 0.7),
        left: w * 0.15,
        top: h * 0.15,
        fill: "rgba(0,0,0,0)",
        stroke: "#22c55e",
        strokeDashArray: [6, 6],
        selectable: false,
        evented: false,
        hasBorders: false,
        hasControls: false,
        hoverCursor: "default",
        excludeFromExport: true,
        name: "printArea",
      });

      safeAreaRef.current = safeRect;
      instance.add(safeRect);
      instance.sendObjectToBack(safeRect);
      safeRect.setCoords();
    };

    const constrainToSafeArea = (target: fabric.FabricObject) => {
      if (!safeAreaRef.current) return;
      const safeBounds = safeAreaRef.current.getBoundingRect();

      target.setCoords();
      const objBounds = target.getBoundingRect();

      let { left = 0, top = 0, scaleX = 1, scaleY = 1 } = target;

      if (objBounds.width > safeBounds.width) {
        const scaleFactor = safeBounds.width / objBounds.width;
        scaleX *= scaleFactor;
        scaleY *= scaleFactor;
        target.set({ scaleX, scaleY });
        target.setCoords();
      }

      if (objBounds.height > safeBounds.height) {
        const scaleFactor = safeBounds.height / objBounds.height;
        scaleX *= scaleFactor;
        scaleY *= scaleFactor;
        target.set({ scaleX, scaleY });
        target.setCoords();
      }

      const updatedBounds = target.getBoundingRect();

      const deltaXMin = safeBounds.left - updatedBounds.left;
      const deltaYMin = safeBounds.top - updatedBounds.top;
      const deltaXMax =
        safeBounds.left +
        safeBounds.width -
        (updatedBounds.left + updatedBounds.width);
      const deltaYMax =
        safeBounds.top +
        safeBounds.height -
        (updatedBounds.top + updatedBounds.height);

      if (deltaXMin > 0) left += deltaXMin;
      if (deltaXMax < 0) left += deltaXMax;
      if (deltaYMin > 0) top += deltaYMin;
      if (deltaYMax < 0) top += deltaYMax;

      target.set({ left, top });
      target.setCoords();
    };

    const handleMove = (
      e: fabric.BasicTransformEvent<fabric.TPointerEvent> & {
        target?: fabric.FabricObject;
      },
    ) => {
      const target = e.target;
      if (!target || target === safeAreaRef.current) return;
      snapToCenters(target);
      constrainToSafeArea(target);
    };

    const handleScaleOrRotate = (
      e: fabric.BasicTransformEvent<fabric.TPointerEvent> & {
        target?: fabric.FabricObject;
      },
    ) => {
      const target = e.target;
      if (!target || target === safeAreaRef.current) return;
      constrainToSafeArea(target);
    };

    const clearGuides = () => {
      const { vertical, horizontal } = guideRefs.current;
      if (vertical) {
        instance.remove(vertical);
        guideRefs.current.vertical = null;
      }
      if (horizontal) {
        instance.remove(horizontal);
        guideRefs.current.horizontal = null;
      }
    };
    clearGuidesRef.current = clearGuides;

    const snapToCenters = (target: fabric.FabricObject) => {
      if (!safeAreaRef.current) return;

      const tolerance = 6; // px tolerance for snapping

      const safeBounds = safeAreaRef.current.getBoundingRect();
      const canvasCenter = {
        x: instance.getWidth() / 2,
        y: instance.getHeight() / 2,
      };
      const safeCenter = {
        x: safeBounds.left + safeBounds.width / 2,
        y: safeBounds.top + safeBounds.height / 2,
      };

      target.setCoords();
      const bounds = target.getBoundingRect();
      const objCenter = {
        x: bounds.left + bounds.width / 2,
        y: bounds.top + bounds.height / 2,
      };

      const candidates = [
        {
          type: "canvasX",
          value: canvasCenter.x,
          diff: Math.abs(objCenter.x - canvasCenter.x),
        },
        {
          type: "canvasY",
          value: canvasCenter.y,
          diff: Math.abs(objCenter.y - canvasCenter.y),
        },
        {
          type: "safeX",
          value: safeCenter.x,
          diff: Math.abs(objCenter.x - safeCenter.x),
        },
        {
          type: "safeY",
          value: safeCenter.y,
          diff: Math.abs(objCenter.y - safeCenter.y),
        },
      ];

      let snapX: number | null = null;
      let snapY: number | null = null;

      candidates
        .filter((c) => c.diff <= tolerance)
        .sort((a, b) => a.diff - b.diff)
        .forEach((c) => {
          if ((c.type === "canvasX" || c.type === "safeX") && snapX === null) {
            snapX = c.value;
          }
          if ((c.type === "canvasY" || c.type === "safeY") && snapY === null) {
            snapY = c.value;
          }
        });

      const updates: Partial<fabric.FabricObject> = {};

      if (snapX !== null) {
        updates.left = snapX - bounds.width / 2;
        showVerticalGuide(snapX);
      } else {
        hideVerticalGuide();
      }

      if (snapY !== null) {
        updates.top = snapY - bounds.height / 2;
        showHorizontalGuide(snapY);
      } else {
        hideHorizontalGuide();
      }

      if (updates.left !== undefined || updates.top !== undefined) {
        target.set(updates);
        target.setCoords();
      }
    };

    const makeGuide = (points: [number, number, number, number]) =>
      new fabric.Line(points, {
        stroke: "#22c55e",
        strokeWidth: 1.5,
        selectable: false,
        evented: false,
        excludeFromExport: true,
        perPixelTargetFind: false,
        opacity: 0.9,
      });

    const showVerticalGuide = (x: number) => {
      const height = instance.getHeight();
      if (guideRefs.current.vertical) {
        guideRefs.current.vertical.set({ x1: x, x2: x, y1: 0, y2: height });
        guideRefs.current.vertical.setCoords();
      } else {
        guideRefs.current.vertical = makeGuide([x, 0, x, height]);
        instance.add(guideRefs.current.vertical);
      }
      instance.bringObjectToFront(guideRefs.current.vertical!);
    };

    const showHorizontalGuide = (y: number) => {
      const width = instance.getWidth();
      if (guideRefs.current.horizontal) {
        guideRefs.current.horizontal.set({ x1: 0, x2: width, y1: y, y2: y });
        guideRefs.current.horizontal.setCoords();
      } else {
        guideRefs.current.horizontal = makeGuide([0, y, width, y]);
        instance.add(guideRefs.current.horizontal);
      }
      instance.bringObjectToFront(guideRefs.current.horizontal!);
    };

    const hideVerticalGuide = () => {
      if (guideRefs.current.vertical) {
        instance.remove(guideRefs.current.vertical);
        guideRefs.current.vertical = null;
      }
    };

    const hideHorizontalGuide = () => {
      if (guideRefs.current.horizontal) {
        instance.remove(guideRefs.current.horizontal);
        guideRefs.current.horizontal = null;
      }
    };

    const resizeToContainer = () => {
      const container = containerRef.current;
      if (!container) return;

      const width = container.clientWidth;
      const height = container.clientHeight;

      instance.setWidth(width);
      instance.setHeight(height);
      // Keep viewport transform at identity so bounding boxes and center math stay in CSS pixels
      instance.setViewportTransform([1, 0, 0, 1, 0, 0]);
      ensureSafeArea();
      updateSafeArea();
      instance.renderAll();
    };

    resizeToContainer();

    instance.on("object:moving", handleMove);
    instance.on("object:scaling", handleScaleOrRotate);
    instance.on("object:rotating", handleScaleOrRotate);
    instance.on("mouse:up", clearGuides);
    instance.on("object:added", saveToHistory);
    instance.on("object:modified", saveToHistory);
    instance.on("object:removed", saveToHistory);

    // Add keyboard shortcuts for undo/redo
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (tagName === "input" || tagName === "textarea" || target?.closest("[contenteditable='true']")) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          redoRef.current?.();
        } else {
          undoRef.current?.();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === "y") {
        e.preventDefault();
        redoRef.current?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    const keepSafeAreaBehind = () => {
      if (safeAreaRef.current) {
        instance.sendObjectToBack(safeAreaRef.current);
      }
    };

    addTextRef.current = (text = "Your text", options = {}) => {
      ensureSafeArea();
      updateSafeArea();
      if (!safeAreaRef.current) return null;

      const safeBounds = safeAreaRef.current.getBoundingRect();

      const iText = new fabric.IText(text, {
        fontSize: options.fontSize ?? 32,
        fill: options.fill ?? "#111827",
        fontFamily: options.fontFamily ?? "Inter",
        originX: "center",
        originY: "center",
        left: safeBounds.left + safeBounds.width / 2,
        top: safeBounds.top + safeBounds.height / 2,
        editable: true,
        objectCaching: false,
        ...options,
      });

      instance.add(iText);
      constrainToSafeArea(iText);
      instance.setActiveObject(iText);
      instance.bringObjectToFront(iText);
      keepSafeAreaBehind();
      instance.renderAll();
      return iText;
    };

    addImageRef.current = async (file: File, options = {}) => {
      const mime = file.type.toLowerCase();
      if (
        !mime.includes("png") &&
        !mime.includes("jpeg") &&
        !mime.includes("jpg") &&
        !mime.includes("svg")
      ) {
        return null;
      }

      ensureSafeArea();
      updateSafeArea();
      if (!safeAreaRef.current) return null;

      let img: fabric.Image | null = null;
      const dataUrl = await fileToDataUrl(file);
      if (mime.includes("svg")) {
        // Load SVG as a group, then rasterize to image
        const group = await new Promise<fabric.Group | fabric.FabricObject[]>(
          (resolve, reject) => {
            fabric.loadSVGFromString(dataUrl, (objects, _options) => {
              const objArray = objects as unknown as fabric.FabricObject[];
              if (!objArray || objArray.length === 0) {
                reject(new Error("Failed to load SVG"));
                return;
              }
              const grp = fabric.util.groupSVGElements(
                objArray as any, // eslint-disable-line @typescript-eslint/no-explicit-any
                _options as any, // eslint-disable-line @typescript-eslint/no-explicit-any
              );
              resolve(grp as any); // eslint-disable-line @typescript-eslint/no-explicit-any
            });
          },
        ).catch(() => null);

        if (group && (group as any).toCanvasElement) { // eslint-disable-line @typescript-eslint/no-explicit-any
          const canvasEl = (group as any).toCanvasElement(); // eslint-disable-line @typescript-eslint/no-explicit-any
          img = new fabric.Image(canvasEl, { objectCaching: false });
        }
      } else {
        img = await fabric.Image.fromURL(
          dataUrl,
          { crossOrigin: "anonymous" as const },
          {
            objectCaching: false,
            ...options,
          },
        );
      }

      if (!img) return null;
      const safeBounds = safeAreaRef.current.getBoundingRect();
      const maxWidth = safeBounds.width * 0.9;
      const maxHeight = safeBounds.height * 0.9;
      const imgWidth = img.width ?? 1;
      const imgHeight = img.height ?? 1;
      const scale = Math.min(maxWidth / imgWidth, maxHeight / imgHeight, 1);

      img.set({
        scaleX: scale,
        scaleY: scale,
        originX: "center",
        originY: "center",
        left: safeBounds.left + safeBounds.width / 2,
        top: safeBounds.top + safeBounds.height / 2,
        ...options,
      });

      instance.add(img);
      constrainToSafeArea(img);
      instance.setActiveObject(img);
      instance.bringObjectToFront(img);
      keepSafeAreaBehind();
      instance.renderAll();
      return img;
    };

    layerHelpers.current = {
      bringForward: () => {
        const target = instance.getActiveObject();
        if (!target || target === safeAreaRef.current) return false;
        instance.bringObjectForward(target, true);
        keepSafeAreaBehind();
        instance.renderAll();
        return true;
      },
      sendBackward: () => {
        const target = instance.getActiveObject();
        if (!target || target === safeAreaRef.current) return false;
        instance.sendObjectBackwards(target, true);
        keepSafeAreaBehind();
        instance.renderAll();
        return true;
      },
      bringToFront: () => {
        const target = instance.getActiveObject();
        if (!target || target === safeAreaRef.current) return false;
        instance.bringObjectToFront(target);
        keepSafeAreaBehind();
        instance.renderAll();
        return true;
      },
      sendToBack: () => {
        const target = instance.getActiveObject();
        if (!target || target === safeAreaRef.current) return false;
        instance.sendObjectToBack(target);
        keepSafeAreaBehind();
        instance.renderAll();
        return true;
      },
    };

    const observer = new ResizeObserver(resizeToContainer);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      instance.off("object:moving", handleMove);
      instance.off("object:scaling", handleScaleOrRotate);
      instance.off("object:rotating", handleScaleOrRotate);
      instance.off("mouse:up", clearGuides);
      observer.disconnect();
      instance.dispose();
      setCanvas(null);
      safeAreaRef.current = null;
      addTextRef.current = null;
      addImageRef.current = null;
      layerHelpers.current = {
        bringForward: () => false,
        sendBackward: () => false,
        bringToFront: () => false,
        sendToBack: () => false,
      };
      clearGuidesRef.current = () => {};
    };
  }, []);

  const addText = useCallback(
    (text?: string, options?: Partial<fabric.ITextProps>) =>
      addTextRef.current ? addTextRef.current(text, options) : null,
    [],
  );

  const addImage = useCallback(
    (file: File, options?: Partial<fabric.ImageProps>) =>
      addImageRef.current
        ? addImageRef.current(file, options)
        : Promise.resolve(null),
    [],
  );

  const undoRef = useRef<(() => void) | null>(null);
  const redoRef = useRef<(() => void) | null>(null);

  const performUndo = useCallback(() => {
    if (historyIndexRef.current > 0) {
      historyIndexRef.current--;
      const state = historyRef.current[historyIndexRef.current];

      if (canvas) {
        canvas.loadFromJSON(state.canvasState, () => {
          canvas.renderAll();
          setCanUndo(historyIndexRef.current > 0);
          setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
        });
      }
    }
  }, [canvas]);

  const performRedo = useCallback(() => {
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyIndexRef.current++;
      const state = historyRef.current[historyIndexRef.current];

      if (canvas) {
        canvas.loadFromJSON(state.canvasState, () => {
          canvas.renderAll();
          setCanUndo(historyIndexRef.current > 0);
          setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
        });
      }
    }
  }, [canvas]);

  // eslint-disable-next-line react-hooks/immutability -- refs are intentionally kept in sync with latest callbacks
  undoRef.current = performUndo;
  // eslint-disable-next-line react-hooks/immutability -- refs are intentionally kept in sync with latest callbacks
  redoRef.current = performRedo;

  const bringForward = useCallback(
    () => layerHelpers.current.bringForward(),
    [],
  );
  const sendBackward = useCallback(
    () => layerHelpers.current.sendBackward(),
    [],
  );
  const bringToFront = useCallback(
    () => layerHelpers.current.bringToFront(),
    [],
  );
  const sendToBack = useCallback(() => layerHelpers.current.sendToBack(), []);

  const exportDesignPng = useCallback(async () => {
    const c = canvas;
    if (!c || !safeAreaRef.current) return null;

    clearGuidesRef.current?.();

    const safeBounds = safeAreaRef.current.getBoundingRect();
    const multiplier = 300 / 96; // 300 DPI from default 96 DPI
    const originalBg = c.backgroundColor;

    // eslint-disable-next-line react-hooks/immutability -- Fabric.js canvas property mutation is required for export
    c.backgroundColor = "";
    c.renderAll();

    const dataUrl = c.toDataURL({
      format: "png",
      left: safeBounds.left,
      top: safeBounds.top,
      width: safeBounds.width,
      height: safeBounds.height,
      multiplier,
      enableRetinaScaling: false,
    });
    c.backgroundColor = originalBg;
    c.renderAll();

    const blob = await fetch(dataUrl).then((res) => res.blob());

    return {
      dataUrl,
      blob,
      width: safeBounds.width * multiplier,
      height: safeBounds.height * multiplier,
    };
  }, [canvas]);

  // Mug mode zone management
  const updateMugZoneGuides = useCallback(() => {
    if (!canvas) return;

    // Remove existing zone guides and labels
    zoneGuidesRef.current.forEach((guide) => canvas.remove(guide));
    zoneLabelsRef.current.forEach((label) => canvas.remove(label));
    zoneGuidesRef.current = [];
    zoneLabelsRef.current = [];

    if (!mugMode || !safeAreaRef.current) return;

    const safeBounds = safeAreaRef.current.getBoundingRect();
    const safeWidth = safeBounds.width;
    const safeHeight = safeBounds.height;
    const safeLeft = safeBounds.left;
    const safeTop = safeBounds.top;

    // Create zone divider lines and labels
    MUG_ZONES.forEach((zone, index) => {
      // Add vertical divider at zone start (except for first zone)
      if (index > 0) {
        const xPos = safeLeft + safeWidth * zone.startPercent;
        const line = new fabric.Line(
          [xPos, safeTop, xPos, safeTop + safeHeight],
          {
            stroke: zone.color,
            strokeWidth: 2,
            strokeDashArray: [8, 4],
            selectable: false,
            evented: false,
            excludeFromExport: true,
            name: `zoneGuide-${zone.id}`,
          },
        );
        zoneGuidesRef.current.push(line);
        canvas.add(line);
      }

      // Add zone label at top of each zone
      const zoneCenterX =
        safeLeft + (safeWidth * (zone.startPercent + zone.endPercent)) / 2;
      const label = new fabric.Text(zone.label, {
        left: zoneCenterX,
        top: safeTop - 24,
        fontSize: 12,
        fontFamily: "Inter",
        fill: zone.color,
        originX: "center",
        originY: "center",
        selectable: false,
        evented: false,
        excludeFromExport: true,
        name: `zoneLabel-${zone.id}`,
      });
      zoneLabelsRef.current.push(label);
      canvas.add(label);
    });

    // Send all guides behind user objects but in front of safe area
    [...zoneGuidesRef.current, ...zoneLabelsRef.current].forEach((obj) => {
      canvas.sendObjectToBack(obj);
    });
    if (safeAreaRef.current) {
      canvas.sendObjectToBack(safeAreaRef.current);
    }

    canvas.renderAll();
  }, [canvas, mugMode]);

  // Set mug mode (enables panoramic canvas for full wrap editing)
  const setMugMode = useCallback((enabled: boolean) => {
    setMugModeState(enabled);
    if (enabled) {
      setActiveZone("front");
    }
  }, []);

  // Scroll canvas viewport to center on a specific zone
  const scrollToZone = useCallback(
    (zone: MugZone) => {
      if (!canvas || !safeAreaRef.current) return;

      const zoneConfig = MUG_ZONES.find((z) => z.id === zone);
      if (!zoneConfig) return;

      setActiveZone(zone);

      const safeBounds = safeAreaRef.current.getBoundingRect();
      const zoneCenterX =
        safeBounds.left +
        (safeBounds.width * (zoneConfig.startPercent + zoneConfig.endPercent)) /
          2;
      const canvasWidth = canvas.getWidth();

      // Calculate viewport transform to center the zone
      const offsetX = canvasWidth / 2 - zoneCenterX;
      const currentVpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];

      // Animate to the new position
      const targetVpt: [number, number, number, number, number, number] = [
        currentVpt[0],
        currentVpt[1],
        currentVpt[2],
        currentVpt[3],
        offsetX,
        currentVpt[5],
      ];

      canvas.setViewportTransform(targetVpt);
      canvas.renderAll();
    },
    [canvas],
  );

  // Update zone guides when mug mode changes
  useEffect(() => {
    updateMugZoneGuides();
  }, [mugMode, updateMugZoneGuides]);

  // Zoom constants
  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 3;
  const ZOOM_STEP = 0.25;

  // Zoom in function
  const zoomIn = useCallback(() => {
    if (!canvas) return;
    const newZoom = Math.min(zoomLevel + ZOOM_STEP, MAX_ZOOM);
    const center = canvas.getCenter();
    canvas.zoomToPoint(new fabric.Point(center.left, center.top), newZoom);
    setZoomLevel(newZoom);
    canvas.renderAll();
  }, [canvas, zoomLevel]);

  // Zoom out function
  const zoomOut = useCallback(() => {
    if (!canvas) return;
    const newZoom = Math.max(zoomLevel - ZOOM_STEP, MIN_ZOOM);
    const center = canvas.getCenter();
    canvas.zoomToPoint(new fabric.Point(center.left, center.top), newZoom);
    setZoomLevel(newZoom);
    canvas.renderAll();
  }, [canvas, zoomLevel]);

  // Reset zoom function
  const resetZoom = useCallback(() => {
    if (!canvas) return;
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    setZoomLevel(1);
    canvas.renderAll();
  }, [canvas]);

  // Mouse wheel zoom handler
  useEffect(() => {
    if (!canvas) return;

    const handleWheel = (opt: fabric.TPointerEventInfo<WheelEvent>) => {
      const e = opt.e;
      e.preventDefault();
      e.stopPropagation();

      const delta = e.deltaY;
      let newZoom = canvas.getZoom();
      newZoom *= 0.999 ** delta;
      newZoom = Math.min(Math.max(MIN_ZOOM, newZoom), MAX_ZOOM);

      canvas.zoomToPoint(new fabric.Point(e.offsetX, e.offsetY), newZoom);
      setZoomLevel(newZoom);
      canvas.renderAll();
    };

    canvas.on("mouse:wheel", handleWheel);
    return () => {
      canvas.off("mouse:wheel", handleWheel);
    };
  }, [canvas]);

  // Pan functionality (middle mouse button or Alt+left click)
  useEffect(() => {
    if (!canvas) return;

    const handleMouseDown = (
      opt: fabric.TPointerEventInfo<fabric.TPointerEvent>,
    ) => {
      const e = opt.e as MouseEvent;
      if (e.button === 1 || (e.altKey && e.button === 0)) {
        setIsPanning(true);
        canvas.selection = false;
        lastPosRef.current = { x: e.clientX, y: e.clientY };
        canvas.setCursor("grabbing");
      }
    };

    const handleMouseMove = (
      opt: fabric.TPointerEventInfo<fabric.TPointerEvent>,
    ) => {
      if (!isPanning || !lastPosRef.current) return;
      const e = opt.e as MouseEvent;
      const vpt = canvas.viewportTransform;
      if (!vpt) return;

      vpt[4] += e.clientX - lastPosRef.current.x;
      vpt[5] += e.clientY - lastPosRef.current.y;
      canvas.setViewportTransform(vpt);
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      canvas.renderAll();
    };

    const handleMouseUp = () => {
      if (isPanning) {
        setIsPanning(false);
        canvas.selection = true;
        lastPosRef.current = null;
        canvas.setCursor("default");
      }
    };

    canvas.on("mouse:down", handleMouseDown);
    canvas.on("mouse:move", handleMouseMove);
    canvas.on("mouse:up", handleMouseUp);

    return () => {
      canvas.off("mouse:down", handleMouseDown);
      canvas.off("mouse:move", handleMouseMove);
      canvas.off("mouse:up", handleMouseUp);
    };
  }, [canvas, isPanning]);

  return {
    containerRef,
    canvasRef,
    canvas,
    addText,
    addImage,
    bringForward,
    sendBackward,
    bringToFront,
    sendToBack,
    exportDesignPng,
    undo: performUndo,
    redo: performRedo,
    canUndo,
    canRedo,
    setMugMode,
    mugMode,
    activeZone,
    setActiveZone,
    scrollToZone,
    zoomIn,
    zoomOut,
    resetZoom,
    zoomLevel,
    isPanning,
  };
};

export default useFabricCanvas;
