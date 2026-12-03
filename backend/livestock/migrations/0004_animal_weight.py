from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("livestock", "0003_remove_animal_animals_species_valid_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="animal",
            name="weight",
            field=models.CharField(blank=True, max_length=50),
        ),
    ]

