# Etappe 12.0 bis 12.3 · Blender-Integration: Hilfsskript, das Blender im Hintergrund ausführt.
#
# Aufruf durch das Studio (blender120.cjs), nie von Hand nötig:
#   blender --background --disable-autoexec <Datei.blend> --python blender120.py -- <Auftrag.json>
#
# Der Auftrag ist eine JSON-Datei: {"art": "info" | "bild" | "folge", "datei": "...", ...}.
# Das Skript speichert die .blend-Datei nie. Alle Einstellungen gelten nur für diesen Lauf.
# Ergebnisse gehen als Zeilen «KODINI120 {json}» an die Standardausgabe.
import json
import os
import sys

import bpy

MARKE = "KODINI120 "


def melde(daten):
    print(MARKE + json.dumps(daten, ensure_ascii=True), flush=True)


def ende(text):
    melde({"fehler": text})
    sys.exit(3)


def eevee_name():
    # 4.2 bis 4.5: BLENDER_EEVEE_NEXT · davor und ab 5.0: BLENDER_EEVEE
    v = bpy.app.version
    return "BLENDER_EEVEE_NEXT" if (4, 2, 0) <= tuple(v) < (5, 0, 0) else "BLENDER_EEVEE"


def gleiche_datei(a, b):
    try:
        return os.path.samefile(a, b)
    except OSError:
        return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def hat_ton(s):
    # Ton einer Szene: nicht stumme Tonspuren im Video-Editor oder Lautsprecher-Objekte mit Klang.
    try:
        se = s.sequence_editor
        if se is not None:
            alle = getattr(se, "strips_all", None)  # ab 5.0
            if alle is None:
                alle = se.sequences_all
            for x in alle:
                if x.type == "SOUND" and not x.mute:
                    return True
        for o in s.objects:
            if o.type == "SPEAKER" and o.data is not None and o.data.sound is not None and not o.data.muted:
                return True
    except Exception:  # noqa: BLE001 · im Zweifel ohne Ton
        pass
    return False


def szene_info(s):
    r = s.render
    samples = None
    try:
        samples = int(s.cycles.samples) if r.engine == "CYCLES" else int(s.eevee.taa_render_samples)
    except Exception:
        samples = None
    return {
        "name": s.name,
        "start": int(s.frame_start),
        "ende": int(s.frame_end),
        "schritt": int(s.frame_step),
        "fps": r.fps / r.fps_base if r.fps_base else float(r.fps),
        "breite": int(r.resolution_x),
        "hoehe": int(r.resolution_y),
        "prozent": int(r.resolution_percentage),
        "engine": r.engine,
        "kamera": s.camera.name if s.camera else None,
        "samples": samples,
        "ton": hat_ton(s),
    }


def info(auftrag):
    melde({
        "info": {
            "blender": bpy.app.version_string,
            "dateiVersion": ".".join(str(x) for x in bpy.data.version[:2]),
            "neuer": tuple(bpy.data.version[:2]) > tuple(bpy.app.version[:2]),
            "szene": bpy.context.scene.name if bpy.context.scene else None,
            "szenen": [szene_info(s) for s in bpy.data.scenes],
        }
    })


def bild(auftrag):
    s = bpy.data.scenes.get(auftrag["szene"])
    if s is None:
        ende("Die Szene «%s» gibt es in dieser Datei nicht." % auftrag["szene"])
    if s.camera is None:
        ende("Die Szene «%s» hat keine Kamera. Bitte in Blender eine Kamera als aktive Kamera setzen." % s.name)
    r = s.render
    engine = "CYCLES" if auftrag["engine"] == "cycles" else eevee_name()
    try:
        r.engine = engine
    except TypeError:
        ende("Dieses Blender kennt die Renderengine %s nicht." % engine)
    mass = auftrag.get("mass")
    if mass:
        r.resolution_x, r.resolution_y = int(mass[0]), int(mass[1])
        r.resolution_percentage = 100
    if auftrag.get("halb"):
        r.resolution_percentage = max(1, int(r.resolution_percentage / 2))
    r.use_border = False
    r.use_file_extension = True
    r.use_overwrite = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.filepath = auftrag["ziel"]
    s.frame_set(int(auftrag["bild"]))
    bpy.ops.render.render(write_still=True, scene=s.name)
    ziel = bpy.path.abspath(r.filepath)
    if not ziel.lower().endswith(".png"):
        ziel += ".png"
    if not os.path.isfile(ziel):
        ende("Blender hat kein Bild geschrieben.")
    melde({"fertig": ziel, "breite": int(r.resolution_x * r.resolution_percentage / 100), "hoehe": int(r.resolution_y * r.resolution_percentage / 100)})


def folge(auftrag):
    # Bildbereich als nummerierte PNG-Bilder. Vorhandene Bilder bleiben stehen (use_overwrite aus),
    # deshalb rendert ein fortgesetzter Lauf nur, was noch fehlt.
    s = bpy.data.scenes.get(auftrag["szene"])
    if s is None:
        ende("Die Szene «%s» gibt es in dieser Datei nicht." % auftrag["szene"])
    if s.camera is None:
        ende("Die Szene «%s» hat keine Kamera. Bitte in Blender eine Kamera als aktive Kamera setzen." % s.name)
    r = s.render
    engine = "CYCLES" if auftrag["engine"] == "cycles" else eevee_name()
    try:
        r.engine = engine
    except TypeError:
        ende("Dieses Blender kennt die Renderengine %s nicht." % engine)
    mass = auftrag.get("mass")
    if mass:
        r.resolution_x, r.resolution_y = int(mass[0]), int(mass[1])
        r.resolution_percentage = 100
    s.frame_start, s.frame_end = int(auftrag["start"]), int(auftrag["ende"])
    ton = auftrag.get("tonDatei")
    if ton and not os.path.isfile(ton):
        # Ton des Bereichs als WAV mischen (dauert Sekunden). Scheitert das, entsteht das Video ohne Ton.
        try:
            bpy.ops.sound.mixdown(filepath=ton, check_existing=False, relative_path=False, container="WAV", codec="PCM", format="S16")
            melde({"ton": os.path.isfile(ton)})
        except Exception as e:  # noqa: BLE001
            melde({"tonFehler": str(e)[:200]})
    r.use_border = False
    r.use_file_extension = True
    r.use_overwrite = False
    r.use_placeholder = False
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "8"
    r.filepath = os.path.join(auftrag["ordner"], "b_####")
    bpy.ops.render.render(animation=True, scene=s.name)
    melde({"folge": True})


def haupt():
    if "--" not in sys.argv:
        ende("Auftragsdatei fehlt.")
    with open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8") as f:
        auftrag = json.load(f)
    # Scheitert das Öffnen (beschädigt, viel neuere Version), läuft das Skript trotzdem, dann aber in
    # Blenders leerer Startszene. Deshalb zuerst prüfen, ob wirklich die verlangte Datei geladen ist.
    if not bpy.data.filepath or not gleiche_datei(bpy.data.filepath, auftrag["datei"]):
        ende("Blender konnte die Datei nicht öffnen. Sie ist beschädigt oder mit einem neueren Blender gespeichert.")
    art = auftrag.get("art")
    if art == "info":
        info(auftrag)
    elif art == "bild":
        bild(auftrag)
    elif art == "folge":
        folge(auftrag)
    else:
        ende("Unbekannter Auftrag.")


try:
    haupt()
except SystemExit:
    raise
except Exception as e:  # noqa: BLE001 · jede Störung soll als verständliche Zeile ankommen
    melde({"fehler": "Blender meldet: %s" % str(e)[:300]})
    sys.exit(3)
