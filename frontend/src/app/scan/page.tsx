"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Camera,
  UploadCloud,
  RotateCw,
  Zap,
  ZapOff,
  Image as ImageIcon,
  Check,
  AlertCircle,
  Loader2,
  Sparkles,
  RefreshCw,
  Trash2,
  CheckCircle2,
  ScanLine,
  PlusCircle,
  UserX,
  ArrowLeft,
} from "lucide-react";
import { Button, Input, Modal, ScrollingLoader } from "@/components/ui";
import { useScanStore, type ScanMeta } from "@/store/useScanStore";
import { useLivestockStore, type LivestockRecord } from "@/store/useLivestockStore";
import { toast } from "@/store/useToastStore";

export default function ScanPage() {
  return (
    <React.Suspense fallback={null}>
      <ScanContent />
    </React.Suspense>
  );
}

function ScanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ternakId = searchParams.get("ternakId");

  const { analyzeImage, isAnalyzing, analysisProgress } = useScanStore();
  const livestock = useLivestockStore((s) => s.livestock);
  const addLivestock = useLivestockStore((s) => s.addLivestock);
  const recordScanForLivestock = useLivestockStore(
    (s) => s.recordScanForLivestock
  );

  const targetAnimal = React.useMemo(
    () => (ternakId ? livestock.find((item) => item.id === ternakId) : undefined),
    [livestock, ternakId]
  );

  // Post-photo choice modal (when scanning from header without ternakId)
  const [pendingScan, setPendingScan] = React.useState<{
    image: string;
    source: "camera" | "upload";
  } | null>(null);
  const [isChoiceModalOpen, setIsChoiceModalOpen] = React.useState(false);
  const [choiceStep, setChoiceStep] = React.useState<"choose" | "register">("choose");

  // Quick register form state
  const [regTagId, setRegTagId] = React.useState("");
  const [regName, setRegName] = React.useState("");
  const [regCategory, setRegCategory] = React.useState<"sapi" | "kambing" | "domba">("sapi");
  const [regBreed, setRegBreed] = React.useState("");
  const [regAge, setRegAge] = React.useState("");

  // Mode: "camera" | "gallery"
  const [mode, setMode] = React.useState<"camera" | "gallery">("camera");

  // Camera State
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [stream, setStream] = React.useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [facingMode, setFacingMode] = React.useState<"environment" | "user">("environment");
  const [flashOn, setFlashOn] = React.useState(false);
  const [cameraLoading, setCameraLoading] = React.useState(false);

  // Gallery Upload State
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  // Inisialisasi Kamera saat Mode atau Facing Mode Berubah
  React.useEffect(() => {
    let active = true;
    let localStream: MediaStream | null = null;

    if (mode === "camera") {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        Promise.resolve().then(() => {
          if (!active) return;
          setCameraError("Perangkat atau browser Anda tidak mendukung akses kamera langsung.");
          setCameraLoading(false);
        });
        return;
      }

      navigator.mediaDevices
        .getUserMedia({
          video: {
            facingMode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        })
        .then((newStream) => {
          if (!active) {
            newStream.getTracks().forEach((track) => track.stop());
            return;
          }
          localStream = newStream;
          setStream(newStream);
          if (videoRef.current) {
            videoRef.current.srcObject = newStream;
            videoRef.current.play().catch(() => {});
          }
          setCameraLoading(false);
        })
        .catch((err: unknown) => {
          if (!active) return;
          const msg =
            err instanceof Error
              ? err.message
              : "Tidak dapat mengakses kamera. Pastikan izin kamera telah diberikan.";
          setCameraError(msg);
          setCameraLoading(false);
        });
    }

    return () => {
      active = false;
      if (localStream) {
        (localStream as MediaStream).getTracks().forEach((track) => track.stop());
      }
      setStream((currentStream) => {
        if (currentStream) {
          currentStream.getTracks().forEach((track) => track.stop());
        }
        return null;
      });
    };
  }, [mode, facingMode]);

  // Flip Kamera
  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  // Retry Kamera
  const handleRetryCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "environment" : "environment"));
    setCameraLoading(true);
  };

  // Toggle Flash (jika didukung hardware browser)
  const handleToggleFlash = async () => {
    if (!stream) return;
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      try {
        const capabilities = videoTrack.getCapabilities() as { torch?: boolean };
        if (capabilities && "torch" in capabilities) {
          const nextState = !flashOn;
          await (videoTrack.applyConstraints as (c: unknown) => Promise<void>)({
            advanced: [{ torch: nextState }],
          });
          setFlashOn(nextState);
        } else {
          setFlashOn((prev) => !prev);
          toast("Simulasi Flash diaktifkan");
        }
      } catch {
        setFlashOn((prev) => !prev);
      }
    }
  };

  const runAnalysisAndSave = async (
    image: string,
    source: "camera" | "upload",
    meta: ScanMeta
  ) => {
    const result = await analyzeImage(image, source, meta);
    if (meta.animalId) {
      recordScanForLivestock(
        meta.animalId,
        `${result.diagnosis.diseaseName} (${result.diagnosis.confidence}% Akurasi) — ${result.diagnosis.summary}`,
        result.diagnosis.riskLevel
      );
    }
    router.push("/scan/hasil");
  };

  // Capture Snapshot dari Video Stream
  const handleCapturePhoto = async () => {
    if (!videoRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current || document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);

    // Hentikan kamera
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }

    if (ternakId) {
      try {
        await runAnalysisAndSave(dataUrl, "camera", {
          animalId: targetAnimal?.id || ternakId,
          animalName: targetAnimal?.name,
        });
      } catch {
        toast("Gagal memproses gambar. Silakan coba kembali.");
      }
      return;
    }

    setPendingScan({ image: dataUrl, source: "camera" });
    setChoiceStep("choose");
    setIsChoiceModalOpen(true);
  };

  // Handle Pilih File dari Galeri
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast("Mohon pilih file gambar yang valid (JPG, PNG, WEBP).");
      return;
    }
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Drag & Drop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // Hapus Foto Terpilih
  const handleRemovePhoto = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    toast("Foto berhasil dihapus");
  };

  // Jalankan Analisis untuk File Galeri
  const handleStartGalleryAnalysis = async () => {
    if (!previewUrl) {
      toast("Silakan pilih foto hewan terlebih dahulu.");
      return;
    }

    if (ternakId) {
      try {
        await runAnalysisAndSave(previewUrl, "upload", {
          animalId: targetAnimal?.id || ternakId,
          animalName: targetAnimal?.name,
        });
      } catch {
        toast("Gagal menganalisis gambar. Silakan coba lagi.");
      }
      return;
    }

    setPendingScan({ image: previewUrl, source: "upload" });
    setChoiceStep("choose");
    setIsChoiceModalOpen(true);
  };

  const handleScanUnregistered = async () => {
    if (!pendingScan) return;
    setIsChoiceModalOpen(false);
    try {
      await runAnalysisAndSave(pendingScan.image, pendingScan.source, {
        isUnregistered: true,
      });
    } catch {
      toast("Gagal menganalisis gambar. Silakan coba lagi.");
    }
  };

  const handleRegisterAndScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingScan || !regName.trim() || !regTagId.trim()) return;

    const cleanId =
      regTagId.replace(/[^a-zA-Z0-9-]/g, "").toUpperCase() ||
      `TRN-${Date.now()}`;

    const newItem: LivestockRecord = {
      id: cleanId,
      tagId: `ID: ${cleanId}`,
      name: regName.trim(),
      breed: regBreed.trim() || "Ras Unggul",
      age: regAge.trim() ? `${regAge.trim()} Tahun` : "1.5 Tahun",
      weight: "-",
      weightLabel: "Bobot",
      history: "Menunggu hasil pemindaian AI awal.",
      noteType: "Hasil Scan AI Terbaru",
      statusLabel: "Sehat",
      statusVariant: "success",
      category: regCategory,
      themeColor: regCategory === "sapi" ? "olive" : "teal",
      bgGradient:
        regCategory === "sapi"
          ? "from-[#e4ded0] to-[#d6cbb8]"
          : "from-[#cadbd7] to-[#b7cbc7]",
      iconType: regCategory === "sapi" ? "shield" : "tag",
    };

    addLivestock(newItem);
    setIsChoiceModalOpen(false);
    setRegTagId("");
    setRegName("");
    setRegBreed("");
    setRegAge("");

    try {
      await runAnalysisAndSave(pendingScan.image, pendingScan.source, {
        animalId: cleanId,
        animalName: newItem.name,
      });
    } catch {
      toast("Gagal menganalisis gambar. Silakan coba lagi.");
    }
  };

  return (
    <div className="w-full flex flex-col flex-1 gap-6 relative">
      <canvas ref={canvasRef} className="hidden" />

      {/* Header Title & Mode Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-teal-dark tracking-tight">
            Scan Your Animal
          </h1>
          <p className="font-body text-sm sm:text-base text-slate-500 mt-1">
            Pindai bagian tubuh hewan yang bergejala untuk identifikasi instan
          </p>
          {ternakId && (
            <div className="mt-2.5 inline-flex items-center gap-2 rounded-full bg-[#133539] text-[#f8fafc] px-3.5 py-1 text-xs font-medium">
              <span className="font-mono text-[#21abb8]">{ternakId}</span>
              {targetAnimal && (
                <>
                  <span className="text-white/40">•</span>
                  <span>{targetAnimal.name}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Tab Switcher: Kamera vs Galeri */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-200/70 border border-slate-300/70 self-start sm:self-auto backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMode("camera")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              mode === "camera"
                ? "bg-[#21abb8] text-white shadow-sm"
                : "text-slate-600 hover:text-teal-dark hover:bg-white/60"
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Kamera Langsung</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("gallery")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              mode === "gallery"
                ? "bg-[#21abb8] text-white shadow-sm"
                : "text-slate-600 hover:text-teal-dark hover:bg-white/60"
            }`}
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload Galeri</span>
          </button>
        </div>
      </div>

      {/* ========================================================
          MODE 1: KAMERA FOTO LANGSUNG (Scan Foto Langsung.png)
         ======================================================== */}
      {mode === "camera" && (
        <div className="relative w-full flex-1 min-h-[460px] sm:min-h-[540px] rounded-2xl overflow-hidden bg-[#0a111a] border border-white/15 shadow-2xl flex items-center justify-center">
          {/* Flash Effect Overlay */}
          {flashOn && (
            <div className="absolute inset-0 bg-white/20 pointer-events-none z-30 transition-opacity" />
          )}

          {/* Live Video Viewfinder */}
          {!cameraError ? (
            <video
              ref={videoRef}
              playsInline
              autoPlay
              muted
              className="w-full h-full object-cover absolute inset-0 z-0"
            />
          ) : (
            /* Fallback jika izin kamera ditolak / tidak tersedia */
            <div className="z-10 flex flex-col items-center justify-center p-8 text-center max-w-md">
              <div className="w-16 h-16 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mb-4">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h3 className="font-display text-xl text-white mb-2">Akses Kamera Terkendala</h3>
              <p className="text-sm text-slate-400 mb-6">{cameraError}</p>
              <div className="flex gap-3">
                <Button
                  variant="teal"
                  shape="rounded"
                  size="sm"
                  onClick={handleRetryCamera}
                >
                  <RefreshCw className="w-4 h-4 mr-1.5" /> Coba Lagi
                </Button>
                <button
                  type="button"
                  onClick={() => setMode("gallery")}
                  className="inline-flex items-center justify-center font-bold text-sm px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all cursor-pointer"
                >
                  Gunakan Upload Galeri
                </button>
              </div>
            </div>
          )}

          {/* Loading Indicator */}
          {cameraLoading && (
            <div className="absolute inset-0 bg-black/60 z-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 text-teal-accent animate-spin" />
              <p className="text-sm text-slate-300 font-semibold">Mengaktifkan kamera...</p>
            </div>
          )}

          {/* Viewfinder Overlay Controls */}
          {!cameraError && (
            <>
              {/* Top-Right Controls: Flip Camera & Flash Toggle */}
              <div className="absolute top-5 right-5 z-20 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md text-white border border-white/20 flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-lg"
                  aria-label="Pembalik kamera"
                  title="Ganti Kamera Depan/Belakang"
                >
                  <RotateCw className="w-5 h-5 text-slate-200" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleFlash}
                  className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-lg ${
                    flashOn
                      ? "bg-amber-400 text-teal-dark border-amber-300"
                      : "bg-black/50 hover:bg-black/75 text-white border-white/20"
                  }`}
                  aria-label="Saklar flash"
                  title="Nyalakan/Matikan Flash"
                >
                  {flashOn ? <Zap className="w-5 h-5 fill-current" /> : <ZapOff className="w-5 h-5 text-slate-200" />}
                </button>
              </div>

              {/* Center Target Box: Reticle Scan (Sesuai Wireframe Scan Foto Langsung.png) */}
              <div className="z-10 pointer-events-none flex flex-col items-center justify-center w-[280px] h-[280px] sm:w-[340px] sm:h-[340px] relative">
                {/* 4 Corner L-Shapes Reticle */}
                <div className="absolute -top-1 -left-1 w-8 h-8 border-t-2 border-l-2 border-[#21abb8] rounded-tl-lg" />
                <div className="absolute -top-1 -right-1 w-8 h-8 border-t-2 border-r-2 border-[#21abb8] rounded-tr-lg" />
                <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-2 border-l-2 border-[#21abb8] rounded-bl-lg" />
                <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-2 border-r-2 border-[#21abb8] rounded-br-lg" />

                {/* Inner Outline */}
                <div className="w-full h-full border border-[#21abb8]/40 rounded-2xl" />
              </div>

              {/* Bottom Controls Bar */}
              <div className="absolute bottom-6 inset-x-6 z-20 flex items-center justify-between pointer-events-none">
                {/* Bottom-Left: Pilih gambar dari galeri */}
                <button
                  type="button"
                  onClick={() => setMode("gallery")}
                  className="pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-black/60 hover:bg-black/85 backdrop-blur-md text-white text-xs sm:text-sm font-body font-bold border border-white/20 transition-all hover:scale-105 active:scale-95 shadow-xl cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-teal-accent" />
                  <span>Pilih gambar dari galeri</span>
                </button>

                {/* Bottom-Center: Big Camera Shutter Button */}
                <div className="absolute left-1/2 -translate-x-1/2 bottom-0 pointer-events-auto">
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="w-18 h-18 sm:w-20 sm:h-20 rounded-full border-4 border-white bg-transparent flex items-center justify-center p-1.5 shadow-lg transition-all hover:scale-105 active:scale-90 cursor-pointer"
                    aria-label="Ambil foto untuk scan"
                  >
                    <div className="w-full h-full rounded-full bg-white" />
                  </button>
                </div>

                {/* Spacer placeholder for balance */}
                <div className="w-24 hidden sm:block" />
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================
          MODE 2: UPLOAD FOTO DARI GALERI (Scan Upload Gambar.png)
         ======================================================== */}
      {mode === "gallery" && (
        <div className="w-full flex flex-col gap-8 flex-1">
          {/* Dashed Dropzone Card Container (Sesuai Wireframe Scan Upload Gambar.png) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`w-full flex-1 min-h-[380px] sm:min-h-[440px] rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-8 sm:p-12 text-center relative ${
              isDragging
                ? "border-teal-accent bg-teal-tint/30"
                : "border-slate-300 bg-white hover:border-teal-base shadow-xs"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />

            {!previewUrl ? (
              <div className="flex flex-col items-center max-w-md">
                {/* Cloud Upload Icon Circle (Sesuai Wireframe) */}
                <div className="w-20 h-20 rounded-full bg-teal-tint text-teal-base border border-teal-accent/30 flex items-center justify-center mb-6 shadow-xs">
                  <UploadCloud className="w-10 h-10" />
                </div>

                <h3 className="font-display text-2xl sm:text-3xl text-teal-dark mb-2 tracking-tight">
                  Upload Foto Hewan dari Galeri
                </h3>
                <p className="font-body text-xs sm:text-sm text-slate-500 mb-8 leading-relaxed max-w-sm">
                  Format didukung: JPG, PNG, WEBP. Pastikan fokus gambar jelas dan pencahayaan memadai.
                </p>

                {/* Tombol Pilih Foto (Sesuai Wireframe) */}
                <Button
                  variant="teal"
                  shape="rounded"
                  size="md"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-8 py-3 text-base shadow-md"
                >
                  Pilih Foto
                </Button>
              </div>
            ) : (
              /* Preview Gambar yang Dipilih */
              <div className="flex flex-col items-center gap-4 max-w-md w-full">
                <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-2xl overflow-hidden border-2 border-teal-base shadow-lg group bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Preview ternak"
                    className="w-full h-full object-cover"
                  />
                  {/* Tombol Hapus Cepat (Icon X/Trash) di Pojok Kanan Atas */}
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="absolute top-3 right-3 w-9 h-9 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg transition-all hover:scale-110 active:scale-95 cursor-pointer z-10"
                    title="Hapus foto ini"
                    aria-label="Hapus foto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-teal-base font-bold">
                  <Check className="w-4 h-4" />
                  <span className="truncate max-w-[280px]">Foto terpilih: {selectedFile?.name || "Unggahan"}</span>
                </div>

                {/* Tombol Aksi: Ganti Foto */}
                <div className="flex items-center gap-3 mt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-white hover:bg-slate-50 text-teal-dark border border-slate-200 transition-all shadow-xs cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-teal-base" />
                    <span>Ganti Foto</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Action CTA Button: Mulai Analisis (Scan) (Sesuai Wireframe) */}
          <div className="flex justify-center pb-6">
            <button
              type="button"
              disabled={!previewUrl || isAnalyzing}
              onClick={handleStartGalleryAnalysis}
              className={`w-full sm:w-auto min-w-[280px] px-10 py-4 rounded-2xl font-display text-lg tracking-wide shadow-md transition-all ${
                previewUrl && !isAnalyzing
                  ? "bg-[#9bb859] hover:bg-[#88a546] text-white hover:scale-105 active:scale-95 shadow-olive-base/20 cursor-pointer"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300/60"
              }`}
            >
              Mulai Analisis (Scan)
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          CLINICAL AI DIAGNOSTIC LOADING SCREEN (ScrollingLoader)
         ======================================================== */}
      {isAnalyzing && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 bg-[#133539]/92 backdrop-blur-2xl text-[#f8fafc] flex flex-col justify-between px-6 sm:px-10 lg:px-14 py-8"
        >
          {/* Top Bar */}
          <div className="w-full flex items-center justify-between">
            <span className="font-[family-name:var(--font-editorial)] uppercase text-3xl sm:text-4xl tracking-[-0.02em] leading-none text-[#f8fafc]">
              AniMedix
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#21abb8] tabular-nums">
              {analysisProgress}%
            </span>
          </div>

          {/* Center Scrolling Loader */}
          <div className="flex flex-col items-center justify-center gap-6 my-auto">
            <ScrollingLoader label="Loading" />
            <p className="text-xs sm:text-sm font-body text-[#cbd5e1] text-center max-w-sm">
              Sedang menganalisis citra gejala ternak Anda...
            </p>
          </div>

          {/* Bottom Note */}
          <div className="w-full text-center text-xs text-slate-400 font-body">
            Menyiapkan laporan hasil diagnosis awal Anda
          </div>
        </div>
      )}

      {/* ========================================================
          POST-PHOTO CHOICE MODAL (Header Scan Flow)
         ======================================================== */}
      <Modal
        isOpen={isChoiceModalOpen}
        onClose={() => setIsChoiceModalOpen(false)}
        className="max-w-md text-left items-stretch"
      >
        {choiceStep === "choose" ? (
          <div className="flex flex-col gap-4">
            {pendingScan && (
              <div className="w-full h-40 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingScan.image}
                  alt="Foto ternak yang diambil"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div>
              <h2 className="font-display text-2xl text-teal-dark">
                Simpan Hasil Scan ke Ternak?
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-body mt-1 leading-relaxed">
                Daftarkan foto ini sebagai ternak baru agar riwayat medisnya
                tersimpan, atau lanjutkan sebagai ternak tak terdaftar.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setChoiceStep("register")}
                className="w-full flex items-center justify-center gap-2 rounded-full bg-[#133539] hover:bg-[#1f646b] text-white px-5 py-3 text-sm font-medium transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-[#21abb8]" />
                <span>Daftarkan Ternak</span>
              </button>

              <button
                type="button"
                onClick={handleScanUnregistered}
                className="w-full flex items-center justify-center gap-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#133539] px-5 py-3 text-sm font-medium transition-colors cursor-pointer"
              >
                <UserX className="w-4 h-4 text-slate-500" />
                <span>Scan sebagai Tak Terdaftar</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegisterAndScan} className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl text-teal-dark">
                Daftarkan Ternak Baru
              </h2>
              <button
                type="button"
                onClick={() => setChoiceStep("choose")}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-teal-dark cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 font-body">
                  ID / Eartag
                </label>
                <Input
                  placeholder="Mis: KMB-004"
                  value={regTagId}
                  onChange={(e) => setRegTagId(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 font-body">
                  Kategori
                </label>
                <select
                  value={regCategory}
                  onChange={(e) =>
                    setRegCategory(e.target.value as "sapi" | "kambing" | "domba")
                  }
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-teal-dark focus:outline-none focus:ring-2 focus:ring-teal-accent"
                >
                  <option value="sapi">Sapi</option>
                  <option value="kambing">Kambing</option>
                  <option value="domba">Domba</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 font-body">
                Nama Ternak
              </label>
              <Input
                placeholder="Mis: Si Belang"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 font-body">
                  Ras (Opsional)
                </label>
                <Input
                  placeholder="Mis: Limosin"
                  value={regBreed}
                  onChange={(e) => setRegBreed(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 font-body">
                  Usia (Tahun)
                </label>
                <Input
                  placeholder="Mis: 2"
                  value={regAge}
                  onChange={(e) => setRegAge(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsChoiceModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" variant="teal">
                Daftarkan &amp; Mulai Scan
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
