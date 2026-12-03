import uuid

from django.conf import settings
from django.db import models, transaction
from django.db.models import Q
from django.db.models.functions import Lower


def animal_photo_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "img"
    return f"animals/{uuid.uuid4().hex}.{ext}"


SPECIES_PREFIX = {
    "sapi_kerbau": "SK",
    "kambing_domba": "KD",
    "ayam": "AY",
    "babi": "BB",
    "ikan_tambak": "IK",
    "udang_tambak": "UD",
}


class Animal(models.Model):
    SPECIES = [
        ("sapi_kerbau", "Sapi/Kerbau"),
        ("kambing_domba", "Kambing/Domba"),
        ("ayam", "Ayam"),
        ("babi", "Babi"),
        ("ikan_tambak", "Ikan Tambak"),
        ("udang_tambak", "Udang Tambak"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="animals")
    tag_id = models.CharField(max_length=30, blank=True)
    name_or_code = models.CharField(max_length=100)
    species = models.CharField(max_length=50, choices=SPECIES)
    breed = models.CharField(max_length=100, blank=True)
    age_group = models.CharField(max_length=50, blank=True)
    weight = models.CharField(max_length=50, blank=True)
    history = models.TextField(blank=True)
    photo = models.ImageField(upload_to=animal_photo_path, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "animals"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(species__in=list(SPECIES_PREFIX)),
                name="animals_species_valid",
            ),
            models.UniqueConstraint(
                "user",
                Lower("tag_id"),
                condition=~Q(tag_id=""),
                name="animals_user_tag_ci_unique",
            ),
        ]

    def __str__(self):
        return f"{self.tag_id or self.name_or_code} ({self.species})"


def generate_animal_tag(user, species: str) -> str:
    """Buat tag berurutan per jenis dan pemilik (SK-001, KD-001, AY-001, dll.)."""
    prefix = SPECIES_PREFIX[species]
    existing = Animal.objects.filter(user=user, tag_id__istartswith=f"{prefix}-").values_list("tag_id", flat=True)
    nums = [int(t.split("-", 1)[1]) for t in existing if "-" in t and t.split("-", 1)[1].isdigit()]
    return f"{prefix}-{max(nums, default=0) + 1:03d}"


@transaction.atomic
def resolve_or_create_animal(user, species: str, animal_id=None, animal_name: str = "") -> tuple[Animal, bool]:
    """Ambil hewan milik user jika diberikan, atau buat profil baru otomatis dalam transaksi."""
    if animal_id:
        animal = Animal.objects.filter(pk=animal_id, user=user).first()
        if not animal:
            raise Animal.DoesNotExist("Ternak tidak ditemukan.")
        return animal, False
    tag = generate_animal_tag(user, species)
    animal = Animal.objects.create(
        user=user,
        tag_id=tag,
        name_or_code=(animal_name or "").strip() or tag,
        species=species,
    )
    return animal, True
