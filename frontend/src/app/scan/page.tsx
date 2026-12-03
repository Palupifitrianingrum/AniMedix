"use client";

import * as React from "react";
import Link from "next/link";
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
  RefreshCw,
  Trash2,
  ScanLine,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  UserCheck,
  UserX,
  FileText,
  ClipboardList,
} from "lucide-react";
import { Button, Input, ScrollingLoader } from "@/components/ui";
import { useScanStore, type ScanSource } from "@/store/useScanStore";
import { useLivestockStore } from "@/store/useLivestockStore";
import { useMounted } from "@/hooks/useMounted";
import { toast } from "@/store/useToastStore";

type ScanStep = "registration" | "species" | "photo" | "symptoms" | "data";

type SpeciesKey =
  | "sapi"
  | "kerbau"
  | "ikan"
  | "udang"
  | "ayam"
  | "kambing"
  | "domba"
  | "lainnya";

interface SpeciesOption {
  key: SpeciesKey;
  label: string;
  flowType: "photo-animal" | "photo-droppings" | "symptoms-only";
  hint: string;
}

const SPECIES_OPTIONS: SpeciesOption[] = [
  {
    key: "sapi",
    label: "Sapi",
    flowType: "photo-animal",
    hint: "Foto kondisi hewan • Gejala • Data",
  },
  {
    key: "kerbau",
    label: "Kerbau",
    flowType: "photo-animal",
    hint: "Foto kondisi hewan • Gejala • Data",
  },
  {
    key: "ikan",
    label: "Ikan",
    flowType: "photo-animal",
    hint: "Foto kondisi ikan • Gejala • Data",
  },
  {
    key: "udang",
    label: "Udang",
    flowType: "photo-animal",
    hint: "Foto kondisi udang • Gejala • Data",
  },
  {
    key: "ayam",
    label: "Ayam",
    flowType: "photo-droppings",
    hint: "Foto kotoran ayam • Gejala • Data",
  },
  {
    key: "kambing",
    label: "Kambing",
    flowType: "symptoms-only",
    hint: "Deskripsi gejala • Data (tanpa foto)",
  },
  {
    key: "domba",
    label: "Domba",
    flowType: "symptoms-only",
    hint: "Deskripsi gejala • Data (tanpa foto)",
  },
  {
    key: "lainnya",
    label: "Lainnya (DLL)",
    flowType: "symptoms-only",
    hint: "Deskripsi gejala • Data (tanpa foto)",
  },
];

const QUICK_SYMPTOMS = [
  "Nafsu makan menurun",
  "Lemas / kurang aktif",
  "Mulut berbusa atau luka",
  "Kotoran cair / diare",
  "Demam / suhu tinggi",
  "Bulu atau kulit bermasalah",
];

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
  const mounted = useMounted();

  const { analyzeImage, isAnalyzing, analysisProgress } = useScanStore();
  const storeLivestock = useLivestockStore((s) => s.livestock);
  const recordScanForLivestock = useLivestockStore(
    (s) => s.recordScanForLivestock
  );
  const livestockList = mounted ? storeLivestock : storeLivestock.slice(0, 3);

  const preselectedAnimal = React.useMemo(
    () => (ternakId ? livestockList.find((item) => item.id === ternakId) : undefined),
    [livestockList, ternakId]
  );

  // Flow State
  const [step, setStep] = React.useState<ScanStep>(
    ternakId ? "photo" : "registration"
  );
  const [registrationMode, setRegistrationMode] = React.useState<
    "registered" | "unregistered" | null
  >(ternakId ? "registered" : null);
  const [selectedAnimalId, setSelectedAnimalId] = React.useState<string | null>(
    ternakId
  );
  const [showRegisteredList, setShowRegisteredList] = React.useState(false);

  const selectedAnimal = React.useMemo(
    () =>
      selectedAnimalId
        ? livestockList.find((item) => item.id === selectedAnimalId)
        : preselectedAnimal,
    [livestockList, selectedAnimalId, preselectedAnimal]
  );

  const [species, setSpecies] = React.useState<SpeciesKey | null>(() => {
    if (!ternakId) return null;
    const lower = ternakId.toLowerCase();
    if (lower.includes("kmb")) return "kambing";
    if (lower.includes("dm")) return "domba";
    return "sapi";
  });

  // Sync initial step when preselectedAnimal is resolved on mount
  const mapCategoryToSpecies = (cat: string): SpeciesKey => {
    if (cat === "sapi_kerbau" || cat === "sapi") return "sapi";
    if (cat === "kambing_domba" || cat === "kambing") return "kambing";
    if (cat === "domba") return "domba";
    if (cat === "ayam") return "ayam";
    if (cat === "ikan_tambak" || cat === "ikan") return "ikan";
    if (cat === "udang_tambak" || cat === "udang") return "udang";
    return "lainnya";
  };

  React.useEffect(() => {
    if (!ternakId || !preselectedAnimal) return;
    const cat = mapCategoryToSpecies(preselectedAnimal.category);
    setSpecies(cat);
    setSelectedAnimalId(preselectedAnimal.id);
    setRegistrationMode("registered");
    setAge((prev) => prev || preselectedAnimal.age);
    setWeight((prev) =>
      prev || (preselectedAnimal.weight !== "-" ? preselectedAnimal.weight : "")
    );
    const opt = SPECIES_OPTIONS.find((o) => o.key === cat);
    if (opt?.flowType === "symptoms-only") {
      setStep("symptoms");
    } else {
      setStep("photo");
    }
  }, [ternakId, preselectedAnimal]);

  const selectedSpeciesOption = React.useMemo(
    () => SPECIES_OPTIONS.find((o) => o.key === species) || null,
    [species]
  );
  const needsPhoto =
    selectedSpeciesOption?.flowType === "photo-animal" ||
    selectedSpeciesOption?.flowType === "photo-droppings";

  // Photo State (Step "photo")
  const [mode, setMode] = React.useState<"camera" | "gallery">("camera");
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [stream, setStream] = React.useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [facingMode, setFacingMode] = React.useState<"environment" | "user">(
    "environment"
  );
  const [flashOn, setFlashOn] = React.useState(false);
  const [cameraLoading, setCameraLoading] = React.useState(false);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [capturedPhoto, setCapturedPhoto] = React.useState<{
    image: string;
    source: "camera" | "upload";
  } | null>(null);

  // Symptoms & Animal Data State
  const [symptomsText, setSymptomsText] = React.useState("");
  const [age, setAge] = React.useState("");
  const [weight, setWeight] = React.useState("");
  const [duration, setDuration] = React.useState("");
  const [extraNotes, setExtraNotes] = React.useState("");

  // Camera initialization ONLY when step === "photo" && mode === "camera"
  React.useEffect(() => {
    let active = true;
    let localStream: MediaStream | null = null;

    if (step === "photo" && mode === "camera") {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        Promise.resolve().then(() => {
          if (!active) return;
          setCameraError(
            "Perangkat atau browser Anda tidak mendukung akses kamera langsung."
          );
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
          setCameraError(null);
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
    };
  }, [step, mode, facingMode]);

  React.useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  const handleToggleFlash = async () => {
    if (!stream) {
      setFlashOn((prev) => !prev);
      return;
    }
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      try {
        const capabilities = videoTrack.getCapabilities?.() as MediaTrackCapabilities & {
          torch?: boolean;
        };
        if (capabilities && "torch" in capabilities && capabilities.torch) {
          await videoTrack.applyConstraints({
            advanced: [{ torch: !flashOn } as MediaTrackConstraintSet],
          });
          setFlashOn((prev) => !prev);
        } else {
          setFlashOn((prev) => !prev);
          toast("Simulasi Flash diaktifkan");
        }
      } catch {
        setFlashOn((prev) => !prev);
      }
    }
  };

  const handleCapturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current || document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);

    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }

    setCapturedPhoto({ image: dataUrl, source: "camera" });
    setStep("symptoms");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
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

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleRemovePhoto = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    toast("Foto berhasil dihapus");
  };

  const handleContinueFromGallery = () => {
    if (!previewUrl) {
      toast("Silakan pilih foto terlebih dahulu.");
      return;
    }
    setCapturedPhoto({ image: previewUrl, source: "upload" });
    setStep("symptoms");
  };

  const handleSelectRegisteredAnimal = (animalId: string) => {
    const animal = livestockList.find((a) => a.id === animalId);
    if (!animal) return;
    setRegistrationMode("registered");
    setSelectedAnimalId(animal.id);
    setAge(animal.age);
    setWeight(animal.weight !== "-" ? animal.weight : "");

    const mappedSpecies = mapCategoryToSpecies(animal.category);
    setSpecies(mappedSpecies);
    const opt = SPECIES_OPTIONS.find((o) => o.key === mappedSpecies);
    if (opt?.flowType === "symptoms-only") {
      setCapturedPhoto(null);
      setStep("symptoms");
    } else {
      setStep("photo");
    }
  };

  const handleSelectSpecies = (key: SpeciesKey) => {
    setSpecies(key);
    const opt = SPECIES_OPTIONS.find((o) => o.key === key);
    if (opt?.flowType === "symptoms-only") {
      setCapturedPhoto(null);
      setStep("symptoms");
    } else {
      setStep("photo");
    }
  };

  const handleAddSymptomChip = (chip: string) => {
    setSymptomsText((prev) => {
      if (!prev.trim()) return chip;
      if (prev.toLowerCase().includes(chip.toLowerCase())) return prev;
      return `${prev.trim()}, ${chip.toLowerCase()}`;
    });
  };

  const handleRunAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptomsText.trim()) {
      toast("Mohon deskripsikan gejala hewan terlebih dahulu.");
      return;
    }

    const source: ScanSource = capturedPhoto?.source ?? "symptoms-only";
    const image = capturedPhoto?.image ?? null;

    try {
      const result = await analyzeImage(image, source, {
        animalId: selectedAnimal?.id || selectedAnimalId || undefined,
        animalName: selectedAnimal?.name,
        isUnregistered: registrationMode === "unregistered",
        species: selectedSpeciesOption?.label || species || undefined,
        speciesCode: (selectedAnimal?.category || species || undefined) as
          | import("@/store/useLivestockStore").LivestockSpecies
          | undefined,
        symptomsDescription: symptomsText.trim(),
        animalData: {
          age: age.trim() || undefined,
          weight: weight.trim() || undefined,
          duration: duration.trim() || undefined,
          notes: extraNotes.trim() || undefined,
        },
      });

      const targetId = selectedAnimal?.id || selectedAnimalId;
      if (targetId && registrationMode === "registered") {
        recordScanForLivestock(
          targetId,
          `${result.diagnosis.diseaseName} (${result.diagnosis.confidence}% Akurasi) — ${result.diagnosis.summary}`,
          result.diagnosis.riskLevel
        );
      }

      router.push("/scan/hasil");
    } catch {
      toast("Gagal menganalisis data. Silakan coba lagi.");
    }
  };

  const handleBackStep = () => {
    if (step === "species") {
      setStep("registration");
    } else if (step === "photo") {
      if (ternakId) {
        router.push("/dashboard");
      } else if (registrationMode === "registered") {
        setShowRegisteredList(true);
        setStep("registration");
      } else {
        setStep("species");
      }
    } else if (step === "symptoms") {
      if (needsPhoto) {
        setStep("photo");
      } else if (ternakId) {
        router.push("/dashboard");
      } else if (registrationMode === "registered") {
        setShowRegisteredList(true);
        setStep("registration");
      } else {
        setStep("species");
      }
    } else if (step === "data") {
      setStep("symptoms");
    }
  };

  const stepOrder: ScanStep[] = React.useMemo(() => {
    if (ternakId) {
      return needsPhoto ? ["photo", "symptoms", "data"] : ["symptoms", "data"];
    }
    if (registrationMode === "registered") {
      return needsPhoto
        ? ["registration", "photo", "symptoms", "data"]
        : ["registration", "symptoms", "data"];
    }
    return needsPhoto
      ? ["registration", "species", "photo", "symptoms", "data"]
      : ["registration", "species", "symptoms", "data"];
  }, [ternakId, registrationMode, needsPhoto]);

  const currentStepIdx = Math.max(0, stepOrder.indexOf(step));

  return (
    <div className="w-full flex flex-col flex-1 gap-6 relative">
      <canvas ref={canvasRef} className="hidden" />

      {/* Header & Progress Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-teal-dark tracking-tight">
            Scan Kesehatan Ternak
          </h1>
          <p className="font-body text-sm sm:text-base text-slate-500 mt-1">
            Ikuti langkah pemeriksaan sesuai jenis hewan ternak Anda
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {selectedAnimal && registrationMode === "registered" && (
              <span className="inline-flex items-center gap-2 rounded-full bg-[#133539] text-[#f8fafc] px-3.5 py-1 text-xs font-medium">
                <span className="font-mono text-[#21abb8]">{selectedAnimal.id}</span>
                <span className="text-white/40">•</span>
                <span>{selectedAnimal.name}</span>
              </span>
            )}
            {registrationMode === "unregistered" && (
              <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 text-slate-600 px-3 py-1 text-xs font-medium">
                Ternak Tak Terdaftar
              </span>
            )}
            {selectedSpeciesOption && (
              <span className="inline-flex items-center rounded-full bg-teal-tint text-teal-dark border border-teal-accent/30 px-3 py-1 text-xs font-semibold">
                Jenis: {selectedSpeciesOption.label}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          {step !== "registration" && (
            <button
              type="button"
              onClick={handleBackStep}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-teal-dark transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali</span>
            </button>
          )}
          <span className="font-mono text-xs font-semibold text-teal-base bg-white border border-slate-200 px-3 py-1.5 rounded-full tabular-nums">
            Langkah {currentStepIdx + 1}/{stepOrder.length}
          </span>
        </div>
      </div>

      {/* ========================================================
          STEP 1: PILIH SCAN TERDAFTAR ATAU TAK TERDAFTAR
         ======================================================== */}
      {step === "registration" && (
        <div className="bg-white border border-border-hairline rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-2xl text-teal-dark">
              Pilih Status Pendaftaran Ternak
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Apakah hewan yang akan diperiksa sudah terdaftar di daftar ternak Anda?
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setShowRegisteredList(true)}
              className={`text-left rounded-2xl border p-6 transition-all cursor-pointer flex flex-col gap-3 ${
                showRegisteredList
                  ? "border-[#133539] bg-[#f8fafc] ring-2 ring-[#133539]/10"
                  : "border-slate-200 bg-white hover:border-[#1f646b]"
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-[#133539] text-[#21abb8] flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-xl text-teal-dark">
                  Ternak Terdaftar
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                  Pilih hewan dari daftar ternak Anda agar hasil scan otomatis tersimpan ke rekam medisnya.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowRegisteredList(false);
                setRegistrationMode("unregistered");
                setSelectedAnimalId(null);
                setSpecies(null);
                setStep("species");
              }}
              className="text-left rounded-2xl border border-slate-200 bg-white hover:border-[#1f646b] p-6 transition-all cursor-pointer flex flex-col gap-3"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                <UserX className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-xl text-teal-dark">
                  Ternak Tak Terdaftar
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                  Langsung pilih jenis hewan dan lakukan pemeriksaan tanpa menautkan ke daftar ternak.
                </p>
              </div>
            </button>
          </div>

          {showRegisteredList && (
            <div className="pt-4 border-t border-slate-200 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-lg text-teal-dark">
                  Pilih Hewan dari Daftar Ternak
                </h3>
                <Link
                  href="/ternak"
                  className="text-xs font-semibold text-teal-base hover:text-teal-dark underline underline-offset-4"
                >
                  Kelola / Tambah Ternak
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {livestockList.map((animal) => (
                  <button
                    key={animal.id}
                    type="button"
                    onClick={() => handleSelectRegisteredAnimal(animal.id)}
                    className="text-left rounded-xl border border-slate-200 hover:border-[#1f646b] hover:bg-[#f8fafc] p-4 transition-all cursor-pointer flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium bg-[#133539] text-white px-2.5 py-0.5 rounded-full">
                        {animal.id}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </div>
                    <p className="font-display font-semibold text-base text-teal-dark mt-1">
                      {animal.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {animal.breed} • {animal.age}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          STEP 2: PILIH JENIS HEWAN (HANYA TAK TERDAFTAR)
         ======================================================== */}
      {step === "species" && registrationMode !== "registered" && (
        <div className="bg-white border border-border-hairline rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-2xl text-teal-dark">
              Pilih Jenis Hewan
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Alur pemeriksaan menyesuaikan ketersediaan dataset gambar tiap jenis hewan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {SPECIES_OPTIONS.map((opt) => {
              const isSelected = species === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectSpecies(opt.key)}
                  className={`text-left rounded-2xl border p-5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "border-[#133539] bg-[#f8fafc] ring-2 ring-[#133539]/10"
                      : "border-slate-200 bg-white hover:border-[#1f646b]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl text-teal-dark">
                      {opt.label}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </div>
                  <span className="text-xs text-slate-500 leading-relaxed">
                    {opt.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 3 (CONDITIONAL): FOTO KONDISI / FOTO KOTORAN AYAM
         ======================================================== */}
      {step === "photo" && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-border-hairline rounded-2xl p-5">
            <div>
              <h2 className="font-display text-xl sm:text-2xl text-teal-dark">
                {selectedSpeciesOption?.flowType === "photo-droppings"
                  ? "Foto Kotoran Ayam"
                  : `Foto Kondisi ${selectedSpeciesOption?.label || "Hewan"}`}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {selectedSpeciesOption?.flowType === "photo-droppings"
                  ? "Ambil atau unggah foto kotoran ayam secara dekat dengan pencahayaan cukup."
                  : "Ambil atau unggah foto bagian tubuh/kondisi hewan yang terlihat bergejala."}
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-200/70 border border-slate-300/70 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setMode("camera")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  mode === "camera"
                    ? "bg-white text-teal-dark shadow-xs"
                    : "text-slate-600 hover:text-teal-dark"
                }`}
              >
                <Camera className="w-4 h-4 text-teal-base" />
                <span>Kamera</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("gallery")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  mode === "gallery"
                    ? "bg-white text-teal-dark shadow-xs"
                    : "text-slate-600 hover:text-teal-dark"
                }`}
              >
                <ImageIcon className="w-4 h-4 text-teal-base" />
                <span>Galeri</span>
              </button>
            </div>
          </div>

          {mode === "camera" ? (
            <div className="w-full flex flex-col gap-5">
              <div className="relative w-full h-[380px] sm:h-[460px] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-lg flex items-center justify-center group">
                {!cameraError ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-6 text-slate-300 max-w-md">
                    <div className="w-16 h-16 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center mb-4 text-teal-accent">
                      <AlertCircle className="w-8 h-8" />
                    </div>
                    <h3 className="font-display text-lg text-white mb-2">
                      Kamera Tidak Tersedia
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed mb-5">
                      {cameraError}
                    </p>
                    <Button
                      variant="teal"
                      shape="rounded"
                      size="sm"
                      onClick={() => setMode("gallery")}
                    >
                      Unggah dari Galeri
                    </Button>
                  </div>
                )}

                {!cameraError && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="relative w-60 h-60 sm:w-72 sm:h-72 border-2 border-dashed border-white/60 rounded-2xl flex flex-col items-center justify-center">
                      <ScanLine className="w-8 h-8 text-teal-accent/80 animate-pulse mb-2" />
                      <span className="text-[11px] font-mono text-white/80 tracking-widest uppercase bg-black/40 px-2.5 py-1 rounded-full">
                        {selectedSpeciesOption?.flowType === "photo-droppings"
                          ? "Arahkan ke Kotoran"
                          : "Arahkan ke Bagian Sakit"}
                      </span>
                    </div>
                  </div>
                )}

                {cameraLoading && !cameraError && (
                  <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center text-white gap-3 z-10">
                    <div className="w-8 h-8 border-2 border-teal-accent border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-body text-slate-300">
                      Menyiapkan lensa kamera...
                    </span>
                  </div>
                )}

                {!cameraError && (
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-6 px-6 py-3 rounded-full bg-black/50 backdrop-blur-md border border-white/15 shadow-2xl z-20">
                    <button
                      type="button"
                      onClick={handleToggleFlash}
                      title={flashOn ? "Matikan Flash" : "Nyalakan Flash"}
                      className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                        flashOn
                          ? "bg-amber-400 text-slate-900 shadow-lg scale-105"
                          : "bg-white/10 text-white hover:bg-white/20"
                      }`}
                    >
                      {flashOn ? (
                        <Zap className="w-5 h-5 fill-current" />
                      ) : (
                        <ZapOff className="w-5 h-5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      title="Ambil Foto"
                      className="w-16 h-16 rounded-full bg-white p-1.5 shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center group/shutter"
                    >
                      <div className="w-full h-full rounded-full border-2 border-slate-900 bg-white group-hover/shutter:bg-teal-tint transition-colors" />
                    </button>

                    <button
                      type="button"
                      onClick={handleFlipCamera}
                      title="Balik Kamera"
                      className="w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-all cursor-pointer"
                    >
                      <RotateCw className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="w-full flex flex-col gap-6">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`relative w-full min-h-[340px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-8 text-center transition-all ${
                  isDragging
                    ? "border-teal-base bg-teal-tint/40"
                    : "border-slate-300 bg-white hover:border-teal-accent/70"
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
                    <div className="w-20 h-20 rounded-full bg-teal-tint text-teal-base border border-teal-accent/30 flex items-center justify-center mb-5">
                      <UploadCloud className="w-10 h-10" />
                    </div>
                    <h3 className="font-display text-2xl text-teal-dark mb-2">
                      {selectedSpeciesOption?.flowType === "photo-droppings"
                        ? "Upload Foto Kotoran Ayam"
                        : "Upload Foto Kondisi Hewan"}
                    </h3>
                    <p className="font-body text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed max-w-sm">
                      Format didukung: JPG, PNG, WEBP. Pastikan fokus gambar jelas dan pencahayaan memadai.
                    </p>
                    <Button
                      variant="teal"
                      shape="rounded"
                      size="md"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Pilih Foto
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-4 max-w-md w-full">
                    <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-2xl overflow-hidden border-2 border-teal-base shadow-lg bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Preview foto scan"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="absolute top-3 right-3 w-9 h-9 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg cursor-pointer z-10"
                        title="Hapus foto ini"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-teal-base font-bold">
                      <Check className="w-4 h-4" />
                      <span className="truncate max-w-[260px]">
                        {selectedFile?.name || "Foto terpilih"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-teal-dark border border-slate-200 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-teal-base" />
                      <span>Ganti Foto</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="primary"
                  shape="rounded"
                  size="lg"
                  disabled={!previewUrl}
                  onClick={handleContinueFromGallery}
                  className="min-w-[260px]"
                >
                  Lanjut ke Deskripsi Gejala
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          STEP 4: DESKRIPSI GEJALA HEWAN
         ======================================================== */}
      {step === "symptoms" && (
        <div className="bg-white border border-border-hairline rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-teal-base mb-1">
                <FileText className="w-3.5 h-3.5" />
                <span>Deskripsi Gejala</span>
              </div>
              <h2 className="font-display text-2xl text-teal-dark">
                Ceritakan Gejala pada {selectedSpeciesOption?.label || "Hewan"}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Jelaskan keluhan atau perubahan perilaku yang Anda amati.
              </p>
            </div>

            {capturedPhoto && (
              <div className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={capturedPhoto.image}
                  alt="Foto terlampir"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Pilih Gejala Cepat (Opsional)
            </span>
            <div className="flex flex-wrap gap-2">
              {QUICK_SYMPTOMS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAddSymptomChip(chip)}
                  className="rounded-full border border-slate-200 bg-slate-50 hover:bg-teal-tint hover:border-teal-accent/40 px-3.5 py-1.5 text-xs font-medium text-teal-dark transition-colors cursor-pointer"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Deskripsi Gejala Lengkap *
            </label>
            <textarea
              rows={4}
              value={symptomsText}
              onChange={(e) => setSymptomsText(e.target.value)}
              placeholder="Contoh: Nafsu makan berkurang sejak kemarin, mulut terlihat berbusa, dan ternak tampak lemas..."
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-teal-dark placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-accent"
              required
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              shape="rounded"
              size="lg"
              onClick={() => {
                if (!symptomsText.trim()) {
                  toast("Mohon isi deskripsi gejala terlebih dahulu.");
                  return;
                }
                setStep("data");
              }}
            >
              Lanjut Isi Data
            </Button>
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 5: ISI DATA HEWAN & SUBMIT ANALISIS
         ======================================================== */}
      {step === "data" && (
        <form
          onSubmit={handleRunAnalysis}
          className="bg-white border border-border-hairline rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-teal-base mb-1">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Data Pendukung</span>
            </div>
            <h2 className="font-display text-2xl text-teal-dark">
              Lengkapi Data {selectedSpeciesOption?.label || "Hewan"}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Data ini membantu analisis gejala menjadi lebih akurat.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Usia / Kelompok Umur
              </label>
              <Input
                placeholder="Mis: 2.5 Tahun / 4 Minggu"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Bobot / Estimasi Ukuran
              </label>
              <Input
                placeholder="Mis: 450 Kg / 1.8 Kg"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Lama Gejala Muncul
              </label>
              <Input
                placeholder="Mis: 2 Hari / Sejak pagi"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Catatan Tambahan (Opsional)
              </label>
              <Input
                placeholder="Mis: Kondisi pakan, kandang, suhu"
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 space-y-1">
            <div className="flex items-center gap-2 font-semibold text-teal-dark">
              <CheckCircle2 className="w-4 h-4 text-teal-base" />
              <span>Ringkasan Pemeriksaan</span>
            </div>
            <p>
              Jenis: <b className="text-teal-dark">{selectedSpeciesOption?.label}</b>{" "}
              • Foto:{" "}
              <b className="text-teal-dark">
                {capturedPhoto ? "Terlampir" : "Tanpa Foto (Berbasis Gejala & Data)"}
              </b>
            </p>
            <p className="line-clamp-2">Gejala: {symptomsText}</p>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              shape="rounded"
              size="lg"
              disabled={isAnalyzing}
            >
              Mulai Analisis &amp; Lihat Hasil
            </Button>
          </div>
        </form>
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
          <div className="w-full flex items-center justify-between">
            <span className="font-[family-name:var(--font-editorial)] uppercase text-3xl sm:text-4xl tracking-[-0.02em] leading-none text-[#f8fafc]">
              AniMedix
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#21abb8] tabular-nums">
              {analysisProgress}%
            </span>
          </div>

          <div className="flex flex-col items-center justify-center gap-6 my-auto">
            <ScrollingLoader label="Loading" />
            <p className="text-xs sm:text-sm font-body text-[#cbd5e1] text-center max-w-sm">
              Sedang menganalisis data dan gejala ternak Anda...
            </p>
          </div>

          <div className="w-full text-center text-xs text-slate-400 font-body">
            Menyiapkan laporan hasil diagnosis awal Anda
          </div>
        </div>
      )}
    </div>
  );
}
