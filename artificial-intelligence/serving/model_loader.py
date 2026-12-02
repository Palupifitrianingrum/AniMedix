import io
import json
import os
from pathlib import Path

import timm
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from torchvision import transforms

SCHEMA_PATH = Path(__file__).with_name("model_schema.json")
MODEL_DIR = Path(os.environ.get("MODEL_DIR", str(Path(__file__).resolve().parent.parent / "model")))


class GeMPooling(nn.Module):
    def __init__(self, p: float = 3.0, eps: float = 1e-6):
        super().__init__()
        self.p = nn.Parameter(torch.ones(1) * p)
        self.eps = eps

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_f32 = x.float().clamp(min=self.eps)
        p_f32 = self.p.float().clamp(min=1.0)
        return F.avg_pool2d(x_f32.pow(p_f32), (x.size(-2), x.size(-1))).pow(1.0 / p_f32).to(x.dtype)


class CBAM(nn.Module):
    def __init__(self, channels: int, reduction: int = 16, kernel_size: int = 7):
        super().__init__()
        hidden = max(1, channels // reduction)
        self.channel_mlp = nn.Sequential(
            nn.Linear(channels, hidden, bias=False),
            nn.ReLU(inplace=True),
            nn.Linear(hidden, channels, bias=False),
        )
        self.spatial_conv = nn.Conv2d(2, 1, kernel_size=kernel_size, padding=kernel_size // 2, bias=False)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        b, c, _, _ = x.shape
        channel_att = torch.sigmoid(
            self.channel_mlp(x.mean(dim=(2, 3))) + self.channel_mlp(x.amax(dim=(2, 3)))
        ).view(b, c, 1, 1)
        x = x * channel_att
        spatial_in = torch.cat([x.mean(dim=1, keepdim=True), x.amax(dim=1, keepdim=True)], dim=1)
        return x * torch.sigmoid(self.spatial_conv(spatial_in))


class LivestockConvNeXt(nn.Module):
    def __init__(self, model_name: str, num_classes: int):
        super().__init__()
        self.backbone = timm.create_model(model_name, pretrained=False, num_classes=0)
        nf = self.backbone.num_features
        self.cbam = CBAM(nf)
        self.gem = GeMPooling()
        self.head = nn.Sequential(nn.Flatten(1), nn.LayerNorm(nf), nn.Dropout(0.0), nn.Linear(nf, num_classes))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.head(self.gem(self.cbam(self.backbone.forward_features(x))))


class ModelRegistry:
    def __init__(self):
        self.schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
        self.transform = transforms.Compose(
            [
                transforms.Resize((self.schema["img_size"], self.schema["img_size"])),
                transforms.ToTensor(),
                transforms.Normalize(mean=self.schema["mean"], std=self.schema["std"]),
            ]
        )
        self._cache: dict[str, tuple[nn.Module, dict[int, str]]] = {}

    def get(self, species: str) -> tuple[nn.Module, dict[int, str]]:
        if species not in self.schema["models"]:
            raise ValueError(f"Jenis ternak '{species}' tidak memiliki model CV.")
        if species not in self._cache:
            ckpt = torch.load(MODEL_DIR / self.schema["models"][species], map_location="cpu", weights_only=False)
            model = LivestockConvNeXt(ckpt["base_model_name"], ckpt["num_classes"])
            model.load_state_dict(ckpt["model_state_dict"])
            model.eval()
            idx2label = {int(v): k for k, v in ckpt["label2idx"].items()}
            self._cache[species] = (model, idx2label)
        return self._cache[species]

    def predict(self, species: str, image_bytes: bytes) -> dict:
        model, idx2label = self.get(species)
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        tensor = self.transform(img).unsqueeze(0)
        with torch.no_grad():
            probs_t = F.softmax(model(tensor), dim=1)[0]
        probs = {idx2label[i]: round(float(probs_t[i]) * 100, 2) for i in range(len(idx2label))}
        best_label = max(probs, key=probs.get)
        return {"label": best_label, "confidence": probs[best_label], "probs": probs}
