from fastapi import FastAPI, File, Form, HTTPException, UploadFile

from model_loader import ModelRegistry

app = FastAPI(title="AniMedix ML Service")
registry = ModelRegistry()


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": registry.schema["version"],
        "species": list(registry.schema["models"]),
    }


@app.post("/predict/image")
async def predict_image(species: str = Form(...), image: UploadFile = File(...)):
    if species not in registry.schema["models"]:
        raise HTTPException(status_code=400, detail=f"Species '{species}' tidak didukung.")
    data = await image.read()
    try:
        return registry.predict(species, data)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Gagal memproses gambar: {exc}") from exc
