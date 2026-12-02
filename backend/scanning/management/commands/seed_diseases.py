from django.core.management.base import BaseCommand

from scanning.models import Disease

DISEASE_SEEDS = [
    # Sapi / Kerbau
    ("foot_and_mouth", "Penyakit Mulut dan Kuku (PMK)", "Tinggi", "ruminansia",
     "Infeksi virus akut pada hewan berkuku belah ditandai lepuh mulut dan kuku.",
     "Isolasi hewan sakit, bersihkan kandang dengan disinfektan, jaga asupan pakan lunak."),
    ("lumpy_skin_disease", "Lumpy Skin Disease (LSD)", "Tinggi", "ruminansia",
     "Penyakit kulit bernodul akibat virus yang ditularkan vektor serangga.",
     "Karantina ternak, kendalikan lalat/nyamuk di kandang, jaga kebersihan luka."),
    ("mastitis", "Mastitis", "Sedang", "ruminansia",
     "Peradangan kelenjar ambing akibat infeksi bakteri.",
     "Perah susu secara higienis, kompres hangat ambing, bersihkan alas kandang."),
    ("healthy", "Sehat", "Rendah", "umum",
     "Tidak ditemukan indikasi penyakit klinis pada pemeriksaan visual.",
     "Pertahankan kebersihan kandang, pakan seimbang, dan pemantauan rutin."),
    # Ayam
    ("newcastle_disease", "Tetelo (Newcastle Disease)", "Tinggi", "unggas",
     "Infeksi virus menular pada unggas yang menyerang pernapasan dan saraf.",
     "Pisahkan unggas terduga sakit, sanitasi kandang menyeluruh, hubungi dokter hewan."),
    ("coccidiosis", "Koksidiosis", "Sedang", "unggas",
     "Infeksi parasit protozoa pada saluran pencernaan unggas.",
     "Ganti litter yang basah, jaga ventilasi kandang, pastikan air minum bersih."),
    # Kambing / Domba & Babi
    ("orf", "Orf (Dakangan)", "Sedang", "ruminansia",
     "Infeksi virus pada kulit sekitar mulut dan bibir kambing/domba.",
     "Isolasi ternak, berikan pakan hijauan lunak, jaga kebersihan area mulut."),
    ("scabies", "Skabies (Kudis)", "Sedang", "ruminansia",
     "Infeksi tungau pada kulit menyebabkan gatal hebat dan keropeng.",
     "Mandikan ternak, bersihkan kandang dan peralatan dari tungau."),
    ("swine_erysipelas", "Erisipelas Babi", "Tinggi", "babi",
     "Infeksi bakteri pada babi yang menimbulkan bercak kemerahan khas di kulit.",
     "Isolasi ternak segera, jaga suhu kandang stabil, konsultasikan ke dokter hewan."),
    # Ikan & Udang Tambak
    ("aeromonas", "Infeksi Aeromonas (MAS)", "Sedang", "akuakultur",
     "Infeksi bakteri pada ikan budidaya ditandai borok atau sirip geripis.",
     "Kurangi padat tebar, perbaiki kualitas air dan aerasi tambak."),
    ("wssv", "White Spot Syndrome (WSSV)", "Tinggi", "akuakultur",
     "Infeksi virus berbahaya pada udang ditandai bintik putih pada karapas.",
     "Hentikan pergantian air sementara, pantau kualitas air, segera konsultasi ahli akuakultur."),
]


class Command(BaseCommand):
    help = "Isi data referensi awal tabel Disease."

    def handle(self, *args, **options):
        created = 0
        for code, name, sev, spec, desc, rec in DISEASE_SEEDS:
            _, is_new = Disease.objects.update_or_create(
                code=code,
                defaults={
                    "name": name,
                    "severity_level": sev,
                    "recommended_specialization": spec,
                    "description": desc,
                    "recommendation": rec,
                },
            )
            created += int(is_new)
        self.stdout.write(f"Seed Disease selesai ({created} baru, {len(DISEASE_SEEDS)} total).")
