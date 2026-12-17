# Etappe 12.0 bis 12.3 · Blender-Integration: Hilfsskript, das Blender im Hintergrund ausführt.
# Etappe 14.0 · liest zusätzlich den Inhalt der Szene (Objekte, Materialien, Lichter, Kameras) und führt
# geprüfte Anweisungen aus der festen Auswahl von blender140.js aus. Nur im Arbeitsspeicher.
#
# Aufruf durch das Studio (blender120.cjs), nie von Hand nötig:
#   blender --background --disable-autoexec <Datei.blend> --python blender120.py -- <Auftrag.json>
#
# Der Auftrag ist eine JSON-Datei: {"art": "info" | "bild" | "folge", "datei": "...", ...}.
# Das Skript speichert die geöffnete .blend-Datei nie. Alle Einstellungen gelten nur für diesen Lauf.
#
# Etappe 14.1 · Art "neu": Blender startet ohne Datei, das Skript baut aus einem geprüften Entwurf
# (feste Bausteine aus blender141.js) eine neue Szene und legt sie als neue Datei am Ziel ab, das der
# Server vorgibt (StudioDaten/Blender/Szenen). Eine vorhandene Datei wird dabei nie überschrieben.
# Etappe 14.3 · Art "skript": wie "neu", aber die Szene entsteht aus einem Python-Skript, das blender143.py vorher
# gegen eine Erlaubnisliste prüft (kein Netz, keine Dateien, keine Systembefehle). Zweck "vorschau" rendert ein Bild
# aus dem Arbeitsspeicher, ohne eine .blend-Datei anzulegen; erst Zweck "speichern" legt die neue Datei am Ziel ab.
# Ergebnisse gehen als Zeilen «KODINI120 {json}» an die Standardausgabe.
import json
import math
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


# ───────────── Etappe 14.0 · Inhalt der Szene lesen ─────────────
MIT_MATERIAL = ("MESH", "CURVE", "SURFACE", "FONT", "META")
MAX_OBJEKTE = 300


def _srgb(c):
    c = min(1.0, max(0.0, float(c)))
    return 12.92 * c if c <= 0.0031308 else 1.055 * (c ** (1 / 2.4)) - 0.055


def _linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def als_hex(farbe):
    return "#%02x%02x%02x" % tuple(int(round(_srgb(farbe[i]) * 255)) for i in range(3))


def aus_hex(text):
    return tuple(_linear(int(text[i:i + 2], 16) / 255) for i in (1, 3, 5))


def knoten(baum, art):
    if baum is None:
        return None
    for n in baum.nodes:
        if n.type == art:
            return n
    return None


def eingang(k, *namen):
    for n in namen:
        if n in k.inputs:
            return k.inputs[n]
    return None


def material_info(m):
    aus = {"name": m.name, "farbe": None, "metall": None, "rauheit": None}
    k = knoten(m.node_tree, "BSDF_PRINCIPLED") if m.node_tree else None
    try:
        if k is not None:
            aus["farbe"] = als_hex(eingang(k, "Base Color").default_value)
            aus["metall"] = float(eingang(k, "Metallic").default_value)
            aus["rauheit"] = float(eingang(k, "Roughness").default_value)
        else:
            aus["farbe"] = als_hex(m.diffuse_color)
    except Exception:  # noqa: BLE001 · ungewöhnliches Material: nur der Name
        pass
    return aus


def objekt_info(o):
    if o.rotation_mode in ("QUATERNION", "AXIS_ANGLE"):
        dreh = o.matrix_basis.to_euler("XYZ")
    else:
        dreh = o.rotation_euler
    aus = {
        "name": o.name, "art": o.type,
        "ort": [round(x, 4) for x in o.location],
        "drehung": [round(math.degrees(x), 2) for x in dreh],
        "groesse": [round(x, 4) for x in o.scale],
        "sichtbar": not o.hide_render,
    }
    if o.type in MIT_MATERIAL:
        aus["material"] = [material_info(sl.material) for sl in o.material_slots if sl.material is not None][:4]
    if o.type == "LIGHT" and o.data is not None:
        aus["licht"] = {"art": o.data.type, "staerke": float(o.data.energy), "farbe": als_hex(o.data.color)}
    if o.type == "CAMERA" and o.data is not None:
        aus["brennweite"] = float(o.data.lens)
    if o.type == "FONT" and o.data is not None:
        aus["text"] = o.data.body[:200]
    return aus


def welt_info(s):
    w = s.world
    if w is None:
        return None
    try:
        k = knoten(w.node_tree, "BACKGROUND") if w.node_tree else None
        if k is not None:
            return {"farbe": als_hex(k.inputs[0].default_value), "staerke": float(k.inputs[1].default_value)}
        return {"farbe": als_hex(w.color), "staerke": 1.0}
    except Exception:  # noqa: BLE001
        return None


# ───────────── Etappe 14.0 · Anweisungen ausführen (nur im Arbeitsspeicher) ─────────────
ZIEL_NAME = "Kodini Ziel"
hinweise = []


def kurvenlisten(o):
    # Die Listen mit den Kurven der Animation von o. Seit 4.4 teilen sich ein Objekt und seine Daten (Kamera
    # und Linse) oft eine Aktion mit je einem eigenen Platz (Slot); nur die Kurven des eigenen Platzes zählen.
    # Davor und in alten Dateien liegen die Kurven direkt an der Aktion.
    ad = o.animation_data
    if ad is None or ad.action is None:
        return []
    ebenen = getattr(ad.action, "layers", None)
    platz = getattr(ad, "action_slot", None)
    if ebenen is not None and platz is not None:
        aus = []
        for ebene in ebenen:
            for streifen in ebene.strips:
                sack = streifen.channelbag(platz)
                if sack is not None:
                    aus.append(sack.fcurves)
        return aus
    alt = getattr(ad.action, "fcurves", None)
    return [alt] if alt is not None else []


def kurven_von(o):
    return [f for liste in kurvenlisten(o) for f in liste]


def loese_kurven(o, pfad, index=None):
    # Eine feste Angabe soll gelten: Keyframes genau dieses Werts weichen. Andere Animationen bleiben.
    try:
        for liste in kurvenlisten(o):
            for f in list(liste):
                if f.data_path == pfad and (index is None or f.array_index == index):
                    liste.remove(f)
    except Exception:  # noqa: BLE001 · dann bleibt die Animation der Datei bestehen
        hinweise.append("Die Animation von «%s» liess sich nicht anpassen; die Datei bestimmt dort weiter den Wert." % o.name)


def eigenes_material(o):
    # Jedes Material des Objekts als eigene Kopie am Objekt: andere Objekte mit demselben Material bleiben unberührt.
    if not o.material_slots:
        o.data.materials.append(None)
    aus = []
    for sl in o.material_slots:
        m = sl.material.copy() if sl.material is not None else bpy.data.materials.new("Kodini Material")
        sl.link = "OBJECT"
        sl.material = m
        try:
            if not m.use_nodes:
                m.use_nodes = True
        except Exception:  # noqa: BLE001 · ab 5.0 immer mit Knoten
            pass
        aus.append(m)
    return aus


def a_material(s, o, w):
    ohne = 0
    for m in eigenes_material(o):
        k = knoten(m.node_tree, "BSDF_PRINCIPLED")
        if k is None:
            ohne += 1
            if "farbe" in w:
                m.diffuse_color = aus_hex(w["farbe"]) + (1.0,)
            continue
        if "farbe" in w:
            e = eingang(k, "Base Color")
            for ver in list(e.links):
                m.node_tree.links.remove(ver)  # eine Textur an der Farbe würde die neue Farbe überdecken
            e.default_value = aus_hex(w["farbe"]) + (1.0,)
        if "metall" in w:
            eingang(k, "Metallic").default_value = w["metall"]
        if "rauheit" in w:
            eingang(k, "Roughness").default_value = w["rauheit"]
        if "leuchten" in w:
            eingang(k, "Emission Strength").default_value = w["leuchten"]
            lf = eingang(k, "Emission Color", "Emission")
            if "leuchtfarbe" not in w and w["leuchten"] > 0 and lf is not None and max(lf.default_value[:3]) <= 0:
                lf.default_value = eingang(k, "Base Color").default_value  # schwarz würde nicht leuchten
        if "leuchtfarbe" in w:
            lf = eingang(k, "Emission Color", "Emission")
            if lf is not None:
                lf.default_value = aus_hex(w["leuchtfarbe"]) + (1.0,)
    if ohne:
        hinweise.append("«%s» hat ein Material ohne Standard-Shader; dort wirkt nur ein Teil der Änderung." % o.name)


def setze_ort(o, w):
    for i, k in enumerate(("x", "y", "z")):
        if k in w:
            loese_kurven(o, "location", i)
            o.location[i] = w[k]


def a_objekt(s, o, w):
    setze_ort(o, w)
    if any(k in w for k in ("drehx", "drehy", "drehz")):
        if o.rotation_mode in ("QUATERNION", "AXIS_ANGLE"):
            alt = o.matrix_basis.to_euler("XYZ")
            o.rotation_mode = "XYZ"
            o.rotation_euler = alt
        for i, k in enumerate(("drehx", "drehy", "drehz")):
            if k in w:
                loese_kurven(o, "rotation_euler", i)
                o.rotation_euler[i] = math.radians(w[k])
    if "groesse" in w:
        loese_kurven(o, "scale")
        o.scale = [x * w["groesse"] for x in o.scale]
    for i, k in enumerate(("gx", "gy", "gz")):
        if k in w:
            loese_kurven(o, "scale", i)
            o.scale[i] = w[k]
    if "sichtbar" in w:
        loese_kurven(o, "hide_render")
        o.hide_render = not w["sichtbar"]


def a_licht(s, o, w):
    d = o.data
    if "staerke" in w:
        loese_kurven(d, "energy")
        d.energy = w["staerke"]
    if "farbe" in w:
        loese_kurven(d, "color")
        d.color = aus_hex(w["farbe"])
    if "radius" in w:
        if d.type == "AREA":
            d.size = max(0.001, w["radius"] * 2)
        elif d.type == "SUN":
            hinweise.append("«%s» ist eine Sonne; ein Radius gilt dort nicht." % o.name)
        else:
            d.shadow_soft_size = w["radius"]


def blicke_auf(o, ziel):
    for c in list(o.constraints):
        if c.name == ZIEL_NAME or c.type == "TRACK_TO":
            o.constraints.remove(c)
    c = o.constraints.new("TRACK_TO")
    c.name = ZIEL_NAME
    c.target = ziel
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"


def blick_fest(s):
    # 14.2.4 · In vom Studio gebauten Szenen blickt eine Kamera (oder ein Licht) auf den ORT, an dem ihr Ziel am Anfang
    # steht, und folgt ihm nicht. Sonst steht ein bewegtes Ziel (ein Kolben) im Bild still und alles andere wandert.
    # Betroffen sind nur Ziele, deren Ort animiert ist; das Hilfsobjekt wird nicht gerendert.
    vorher = s.frame_current
    s.frame_set(1)
    bpy.context.view_layer.update()
    for o in list(s.objects):
        for c in o.constraints:
            if c.type != "TRACK_TO" or c.name != ZIEL_NAME or c.target is None:
                continue
            if not any(k.data_path == "location" for k in kurven_von(c.target)):
                continue
            leer = bpy.data.objects.new(("Kodini Blick " + o.name)[:63], None)
            s.collection.objects.link(leer)
            leer.location = c.target.matrix_world.translation.copy()
            leer.hide_render = True
            c.target = leer
    s.frame_set(vorher)


def a_kamera(s, o, w):
    setze_ort(o, w)
    if "brennweite" in w:
        if o.data.type == "PERSP":
            loese_kurven(o.data, "lens")
            o.data.lens = w["brennweite"]
        else:
            hinweise.append("«%s» ist keine perspektivische Kamera; die Brennweite gilt dort nicht." % o.name)
    if "ziel" in w:
        blicke_auf(o, bpy.data.objects[w["ziel"]])
    if w.get("aktiv"):
        s.camera = o


def a_kamerakreis(s, o, w):
    ziel = bpy.data.objects[w["ziel"]]
    bpy.context.view_layer.update()
    mitte = ziel.matrix_world.translation.copy()
    ort = o.matrix_world.translation.copy()
    dx, dy = ort.x - mitte.x, ort.y - mitte.y
    abstand = w.get("abstand", math.hypot(dx, dy))
    if abstand < 0.001:
        abstand = 5.0
    winkel = math.atan2(dy, dx) if math.hypot(dx, dy) > 0.0001 else -math.pi / 2
    hoehe = w.get("hoehe", ort.z)
    # Die Kamera hängt an einem Hilfsobjekt in der Mitte, das sich über den Bildbereich dreht.
    o.animation_data_clear()
    # Zwänge der Datei (Pfad, Ort kopieren, Kind von …) hielten die Kamera sonst an ihrem Platz fest.
    fest = [c for c in o.constraints if c.type != "TRACK_TO"]
    for c in fest:
        o.constraints.remove(c)
    if fest:
        hinweise.append("«%s» hatte eigene Zwänge (Constraints, Anzahl: %d); für die Kamerafahrt gelten sie in diesem Lauf nicht." % (o.name, len(fest)))
    # Marken der Zeitleiste, die auf eine Kamera umschalten, würden die Kamerafahrt beim Rendern ablösen.
    marken = [m for m in s.timeline_markers if m.camera is not None]
    for m in marken:
        m.camera = None
    if marken:
        hinweise.append("Die Szene schaltet über Marken der Zeitleiste zwischen Kameras um; für die Kamerafahrt gilt in diesem Lauf nur «%s»." % o.name)
    achse = bpy.data.objects.new("Kodini Kreis", None)
    s.collection.objects.link(achse)
    achse.location = mitte
    o.parent = achse
    o.matrix_parent_inverse.identity()
    o.location = (abstand * math.cos(winkel), abstand * math.sin(winkel), hoehe - mitte.z)
    blicke_auf(o, ziel)
    try:
        bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    except Exception:  # noqa: BLE001
        pass
    achse.rotation_euler = (0.0, 0.0, 0.0)
    achse.keyframe_insert(data_path="rotation_euler", index=2, frame=s.frame_start)
    achse.rotation_euler = (0.0, 0.0, w["runden"] * 2 * math.pi)
    # Endpunkt ein Bild nach dem Bereich: so schliesst eine volle Runde nahtlos an ihren Anfang an.
    achse.keyframe_insert(data_path="rotation_euler", index=2, frame=s.frame_end + 1)
    # Gleichmässige Drehung: Die Voreinstellung oben wirkt nicht in jedem Blender, deshalb jede Stütze ausdrücklich
    # auf linear. Sonst beginnt die Fahrt so sanft, dass sich die ersten Bilder kaum unterscheiden.
    for kurve in kurven_von(achse):
        for punkt in kurve.keyframe_points:
            punkt.interpolation = "LINEAR"
        kurve.update()
    s.camera = o
    # Selbstprüfung: Steht die Kamera nach einem Zehntel des Bereichs noch am selben Ort, wirkt die Fahrt nicht.
    probe = s.frame_start + max(1, (s.frame_end - s.frame_start + 1) // 10)
    jetzt = s.frame_current
    s.frame_set(s.frame_start)
    a = o.matrix_world.translation.copy()
    s.frame_set(probe)
    b = o.matrix_world.translation.copy()
    s.frame_set(jetzt)
    if (a - b).length < max(0.001, abstand * 0.01) and s.frame_end > s.frame_start:
        hinweise.append("Die Kamerafahrt mit «%s» bewegt die Kamera in dieser Datei nicht. Bitte melden, was die Kamera in Blender festhält." % o.name)


def a_welt(s, o, w):
    welt = s.world
    if welt is None:
        welt = bpy.data.worlds.new("Kodini Welt")
        s.world = welt
    try:
        if not welt.use_nodes:
            welt.use_nodes = True
    except Exception:  # noqa: BLE001
        pass
    k = knoten(welt.node_tree, "BACKGROUND")
    if k is None:
        if "farbe" in w:
            welt.color = aus_hex(w["farbe"])
        hinweise.append("Der Hintergrund dieser Datei ist besonders aufgebaut; die Änderung wirkt nur teilweise.")
        return
    if "farbe" in w:
        for ver in list(k.inputs[0].links):
            welt.node_tree.links.remove(ver)  # ein Himmelsbild würde die Farbe überdecken
        k.inputs[0].default_value = aus_hex(w["farbe"]) + (1.0,)
    if "staerke" in w:
        k.inputs[1].default_value = w["staerke"]


def a_text(s, o, w):
    o.data.body = w["text"]


def a_samples(s, o, w):
    n = int(w["wert"])
    try:
        s.cycles.samples = n
    except Exception:  # noqa: BLE001 · Cycles nicht verfügbar
        pass
    try:
        s.eevee.taa_render_samples = n
    except Exception:  # noqa: BLE001
        pass


# ───────────── Etappe 14.2 · Animation über Keyframes ─────────────
def zeitraum(s, w, nahtlos=False):
    # von und bis sind Sekunden ab dem Startbild des gerenderten Bereichs; ohne Angabe der ganze Bereich.
    fps = s.render.fps / s.render.fps_base if s.render.fps_base else float(s.render.fps)
    a = s.frame_start + int(round(w.get("von", 0.0) * fps))
    # Ohne «bis» endet die Bewegung ein Bild nach dem Bereich: Ganze Runden schliessen so nahtlos an ihren Anfang an.
    b = s.frame_start + int(round(w["bis"] * fps)) if "bis" in w else s.frame_end + (1 if nahtlos else 0)
    return a, max(a + 1, b)


def stuetzen(o, pfad, index, a, b, verlauf):
    # Die Stützen bei a und b auf den gewünschten Verlauf setzen (linear = gleichmässig, weich = Bezier mit Anfahren).
    art = "LINEAR" if verlauf == "linear" else "BEZIER"
    for kurve in kurven_von(o):
        if kurve.data_path != pfad or (index is not None and kurve.array_index != index):
            continue
        for punkt in kurve.keyframe_points:
            if a - 0.5 <= punkt.co[0] <= b + 0.5:
                punkt.interpolation = art
                if art == "BEZIER":
                    punkt.handle_left_type = punkt.handle_right_type = "AUTO_CLAMPED"
        kurve.update()


def bewege(o, pfad, index, von, nach, a, b, verlauf):
    # Ein Wert läuft von Bild a bis Bild b. Frühere Stützen in diesem Zeitraum weichen, andere Zeiträume bleiben.
    for kurve in kurven_von(o):
        if kurve.data_path == pfad and kurve.array_index == index:
            # Rückwärts und über die Nummer: Nach jedem Entfernen ordnet Blender die Stützen neu, gemerkte Verweise gelten dann nicht mehr.
            for nr in reversed(range(len(kurve.keyframe_points))):
                if a <= kurve.keyframe_points[nr].co[0] <= b:
                    kurve.keyframe_points.remove(kurve.keyframe_points[nr])
            kurve.update()
    ziel = getattr(o, pfad)
    for wert, bild in ((von, a), (nach, b)):
        if index is None:
            setattr(o, pfad, wert)
            o.keyframe_insert(data_path=pfad, frame=bild)
        else:
            ziel[index] = wert
            o.keyframe_insert(data_path=pfad, index=index, frame=bild)
    stuetzen(o, pfad, index, a, b, verlauf)


def a_bewegung(s, o, w):
    a, b = zeitraum(s, w)
    for i, k in enumerate(("x", "y", "z")):
        if k in w or "start" + k in w:
            jetzt = o.location[i]
            bewege(o, "location", i, w.get("start" + k, jetzt), w.get(k, jetzt), a, b, w.get("verlauf", "weich"))


def a_drehen(s, o, w):
    a, b = zeitraum(s, w, True)
    if o.rotation_mode in ("QUATERNION", "AXIS_ANGLE"):
        alt = o.matrix_basis.to_euler("XYZ")
        o.rotation_mode = "XYZ"
        o.rotation_euler = alt
    i = ("x", "y", "z").index(w.get("achse", "z"))
    jetzt = o.rotation_euler[i]
    bewege(o, "rotation_euler", i, jetzt, jetzt + w["runden"] * 2 * math.pi, a, b, w.get("verlauf", "linear"))


def a_skalieren(s, o, w):
    a, b = zeitraum(s, w)
    for i in range(3):
        jetzt = o.scale[i]
        bewege(o, "scale", i, jetzt * w.get("start", 1.0), jetzt * w.get("ende", 1.0), a, b, w.get("verlauf", "weich"))


def a_zoom(s, o, w):
    if o.data.type != "PERSP":
        hinweise.append("«%s» ist keine perspektivische Kamera; ein Zoom gilt dort nicht." % o.name)
        return
    a, b = zeitraum(s, w)
    bewege(o.data, "lens", None, w.get("start", o.data.lens), w["ende"], a, b, w.get("verlauf", "weich"))


AUSFUEHRER = {"material": a_material, "objekt": a_objekt, "licht": a_licht, "kamera": a_kamera, "kamerakreis": a_kamerakreis, "welt": a_welt, "text": a_text, "samples": a_samples, "bewegung": a_bewegung, "drehen": a_drehen, "skalieren": a_skalieren, "zoom": a_zoom}
OHNE_OBJEKT = ("welt", "samples")
BEWEGT = ("bewegung", "drehen", "skalieren", "zoom")
ARTEN_JE = {"material": MIT_MATERIAL, "licht": ("LIGHT",), "kamera": ("CAMERA",), "kamerakreis": ("CAMERA",), "text": ("FONT",), "zoom": ("CAMERA",)}


def wende_an(s, liste, nur=None):
    # Die Liste ist vom Studio geprüft. Trotzdem prüft das Skript Art, Objekt und Objektart noch einmal
    # und führt nur aus, was in AUSFUEHRER steht. Es gibt hier kein exec und kein eval.
    if not liste:
        return
    if not isinstance(liste, list) or len(liste) > 60:
        ende("Die Anweisungen haben nicht die erwartete Form.")
    for nr, a in enumerate(liste, 1):
        art = a.get("art") if isinstance(a, dict) else None
        tun = AUSFUEHRER.get(art)
        w = a.get("werte") if tun else None
        if tun is None or not isinstance(w, dict) or (nur is not None and art not in nur):
            ende("Anweisung %d ist unbekannt." % nr)
        o = None
        if art not in OHNE_OBJEKT:
            o = s.objects.get(a.get("objekt") or "")
            if o is None:
                ende("Anweisung %d: Das Objekt «%s» gibt es in der Szene «%s» nicht." % (nr, str(a.get("objekt"))[:60], s.name))
            if art in ARTEN_JE and o.type not in ARTEN_JE[art]:
                ende("Anweisung %d passt nicht zum Objekt «%s»." % (nr, o.name))
            if "ziel" in w and s.objects.get(w["ziel"]) is None:
                ende("Anweisung %d: Das Zielobjekt «%s» gibt es in der Szene nicht." % (nr, str(w["ziel"])[:60]))
        try:
            tun(s, o, w)
        except SystemExit:
            raise
        except Exception as e:  # noqa: BLE001
            ende("Anweisung %d liess sich nicht ausführen: %s" % (nr, str(e)[:200]))
    if nur is None:
        melde({"angewendet": len(liste), "hinweise": hinweise[:8]})


def geraet_der_szene(s):
    try:
        return str(s.cycles.device)
    except Exception:  # noqa: BLE001 · Cycles nicht verfügbar
        return None


GPU_ARTEN = ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL")


def aktiviere_gpu():
    # Cycles rechnet nur dann mit der Grafikkarte, wenn in den Einstellungen von Blender eine Art (OptiX, CUDA, …)
    # gewählt und ein Gerät angehakt ist. Fehlt das, sucht das Skript die erste Art mit einem Gerät.
    # Das gilt nur für diesen Lauf: Die Einstellungen von Blender werden nie gespeichert.
    try:
        p = bpy.context.preferences.addons["cycles"].preferences
    except Exception:  # noqa: BLE001
        return None
    vorher = p.compute_device_type
    for art in ([vorher] if vorher in GPU_ARTEN else []) + [a for a in GPU_ARTEN if a != vorher]:
        try:
            p.compute_device_type = art
        except TypeError:  # diese Art kennt dieses Blender oder dieses System nicht
            continue
        try:
            p.refresh_devices()
        except Exception:  # noqa: BLE001 · ältere Versionen
            try:
                p.get_devices()
            except Exception:  # noqa: BLE001
                pass
        karten = [d for d in p.devices if d.type != "CPU"]
        if not karten:
            continue
        if not any(d.use for d in karten):
            for d in karten:
                d.use = True
        return art
    try:
        p.compute_device_type = vorher
    except Exception:  # noqa: BLE001
        pass
    return None


def rechengeraet(s, wahl):
    # Etappe 14.2.1 · Womit Cycles rechnet. wahl: "gpu", "cpu" oder alles andere = wie in der Datei.
    # Meldet, was wirklich gilt; findet Blender keine Grafikkarte, rechnet der Prozessor (ersatz).
    if s.render.engine != "CYCLES":
        return
    try:
        if wahl == "cpu":
            s.cycles.device = "CPU"
        elif wahl == "gpu":
            s.cycles.device = "GPU"
        if s.cycles.device != "GPU":
            melde({"rechnet": {"geraet": "cpu"}})
            return
        art = aktiviere_gpu()
        if art is None:
            s.cycles.device = "CPU"
            melde({"rechnet": {"geraet": "cpu", "ersatz": True}})
        else:
            melde({"rechnet": {"geraet": "gpu", "art": art}})
    except Exception:  # noqa: BLE001 · dann gilt, was Blender von sich aus tut
        pass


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
        "geraet": geraet_der_szene(s),
        "ton": hat_ton(s),
        "objekte": [objekt_info(o) for o in list(s.objects)[:MAX_OBJEKTE]],
        "objektzahl": len(s.objects),
        "welt": welt_info(s),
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
    rechengeraet(s, auftrag.get("geraet"))
    if auftrag.get("schnell"):
        schnell(s)
        blick_fest(s)
    if auftrag.get("bereich"):
        # Der Bereich des späteren Renderns: eine Kamerafahrt steht in der Vorschau dort, wo sie im Video steht.
        s.frame_start, s.frame_end = int(auftrag["bereich"][0]), int(auftrag["bereich"][1])
    wende_an(s, auftrag.get("aenderungen"))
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
    rechengeraet(s, auftrag.get("geraet"))
    if auftrag.get("schnell"):
        schnell(s)
        blick_fest(s)
    wende_an(s, auftrag.get("aenderungen"))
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
    # 14.2.2 · Zwischen den Bildern behält Cycles Kernel, Netze und Texturen, statt alles je Bild neu zu laden.
    # Das ändert kein Bild und gilt nur für diesen Lauf.
    try:
        r.use_persistent_data = True
    except Exception:  # noqa: BLE001
        pass
    bpy.ops.render.render(animation=True, scene=s.name)
    melde({"folge": True})

# ───────────── Etappe 14.1 · Neue Szene aus geprüften Bausteinen ─────────────
def schnell(s):
    # 14.2.3 · Render-Einstellungen aus Kodinis eigener Datei KodiniDock-1A-Gold (dort 3 bis 6 s je Bild in Full HD) statt der
    # Werkseinstellungen von Blender: Rauschgrenze 0,018, höchstens 3 Lichtsprünge, indirektes Licht begrenzt, Entrauschen
    # auf der Grafikkarte mit schnellem Vorfilter. Ab Werk entrauscht Blender auf dem Prozessor mit genauem Vorfilter;
    # das allein kostete in der Messung (Full HD, 4 Kerne) rund 10 s je Bild, mit schnellem Vorfilter rund 2 s.
    # Dieselbe Szene aus Metallkörpern brauchte mit Werkseinstellungen 16,2 s je Bild, mit diesen 8,5 s (960 × 540, Prozessor).
    c = s.cycles
    for name, wert in (("use_adaptive_sampling", True), ("adaptive_threshold", 0.018), ("max_bounces", 3), ("diffuse_bounces", 4),
                       ("glossy_bounces", 4), ("transmission_bounces", 12), ("volume_bounces", 0), ("sample_clamp_indirect", 3.0),
                       ("use_denoising", True), ("denoiser", "OPENIMAGEDENOISE"), ("denoising_use_gpu", True),
                       ("denoising_prefilter", "FAST"), ("denoising_input_passes", "RGB_ALBEDO_NORMAL")):
        try:
            setattr(c, name, wert)
        except Exception:  # noqa: BLE001 · diese Einstellung kennt dieses Blender nicht
            pass
    try:
        s.render.use_persistent_data = True
    except Exception:  # noqa: BLE001
        pass


FORMATE = {"hd": (1280, 720), "fullhd": (1920, 1080), "uhd": (3840, 2160), "hoch": (1080, 1920), "quadrat": (1080, 1080)}
LICHTARTEN = {"punkt": "POINT", "sonne": "SUN", "flaeche": "AREA", "spot": "SPOT"}
KOERPER = ("wuerfel", "kugel", "zylinder", "kegel", "ring", "ebene", "affe")
STOFF = ("farbe", "metall", "rauheit", "leuchten", "leuchtfarbe")


def ring_netz(dicke, n=48, m=16):
    # Ring mit Aussenradius 1: Rohrmitte auf Radius 1 - r, Rohrradius r.
    r = dicke / 2.0
    gross = 1.0 - r
    punkte, flaechen = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        for j in range(m):
            b = 2 * math.pi * j / m
            q = gross + r * math.cos(b)
            punkte.append((q * math.cos(a), q * math.sin(a), r * math.sin(b)))
    for i in range(n):
        for j in range(m):
            flaechen.append((i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m))
    return punkte, flaechen


def netz(art, name, w):
    import bmesh
    me = bpy.data.meshes.new(name)
    if art == "ring":
        punkte, flaechen = ring_netz(w.get("dicke", 0.25))
        me.from_pydata(punkte, [], flaechen)
    else:
        bm = bmesh.new()
        if art == "wuerfel":
            bmesh.ops.create_cube(bm, size=2.0)
        elif art == "kugel":
            bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=1.0)
        elif art == "zylinder":
            bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=48, radius1=1.0, radius2=1.0, depth=2.0)
        elif art == "kegel":
            bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=48, radius1=1.0, radius2=0.0, depth=2.0)
        elif art == "ebene":
            bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
        else:
            bmesh.ops.create_monkey(bm)
        bm.to_mesh(me)
        bm.free()
    me.update()
    if art in ("kugel", "zylinder", "kegel", "ring", "affe"):
        for f in me.polygons:
            f.use_smooth = len(f.vertices) <= 4  # Deckel bleiben flach und damit scharfkantig
    return me


# ───────────── Eigene Bilder (nach Etappe 14.3) · ein PNG des Nutzers als flache Fläche ─────────────
# Den Pfad gibt nur der Server (Auftrag, Feld bilder: Name → Pfad unter StudioDaten/Blender/Bilder). Der Entwurf nennt
# bloss den Namen. Das Bild wird in die .blend-Datei gepackt, damit die Szene ohne die Datei daneben auskommt.
def lade_bild(name, pfade, geladen):
    pfad = pfade.get(name) if isinstance(pfade, dict) and isinstance(name, str) else None
    if not isinstance(pfad, str) or not os.path.isabs(pfad) or not pfad.lower().endswith(".png") or not os.path.isfile(pfad):
        ende("Das Bild «%s» gibt es nicht." % str(name)[:60])
    if pfad not in geladen:
        try:
            img = bpy.data.images.load(pfad, check_existing=True)
        except Exception:  # noqa: BLE001 · kein lesbares Bild
            ende("Das Bild «%s» liess sich nicht lesen." % name[:60])
        if img.size[0] < 1 or img.size[1] < 1:
            ende("Das Bild «%s» liess sich nicht lesen." % name[:60])
        img.name = name
        try:
            img.pack()
        except Exception:  # noqa: BLE001 · ohne Packen bleibt der Verweis auf die Datei
            hinweise.append("Das Bild «%s» liegt nicht in der Szene selbst; die Datei unter Bilder muss bleiben." % name[:60])
        geladen[pfad] = img
    return geladen[pfad]


def bild_netz(name, breite, hoehe):
    # Rechteck in der XY-Ebene, Mitte im Ursprung, das ganze Bild einmal darauf (UV 0 bis 1).
    me = bpy.data.meshes.new(name)
    x, y = breite / 2.0, hoehe / 2.0
    me.from_pydata([(-x, -y, 0.0), (x, -y, 0.0), (x, y, 0.0), (-x, y, 0.0)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for i, ecke in enumerate(((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        uv.data[i].uv = ecke
    me.update()
    return me


def bild_material(o, img, w):
    # Farbe und Durchsicht kommen aus dem Bild. Die Einstellungen für durchsichtige Stellen heissen je nach
    # Blender-Version anders; was eine Version nicht kennt, wird übergangen.
    mat = bpy.data.materials.new(o.name)
    mat.use_nodes = True
    baum = mat.node_tree
    k = knoten(baum, "BSDF_PRINCIPLED")
    if k is None:
        ende("Blender hat für «%s» kein Standard-Material angelegt." % o.name[:60])
    tex = baum.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.extension = "EXTEND"
    tex.location = (k.location[0] - 360, k.location[1])
    baum.links.new(tex.outputs["Color"], eingang(k, "Base Color"))
    alpha = eingang(k, "Alpha")
    if alpha is not None:
        baum.links.new(tex.outputs["Alpha"], alpha)
    eingang(k, "Roughness").default_value = w.get("rauheit", 0.6)
    if w.get("leuchten", 0.0) > 0:
        lf = eingang(k, "Emission Color", "Emission")
        if lf is not None:
            baum.links.new(tex.outputs["Color"], lf)
        eingang(k, "Emission Strength").default_value = w["leuchten"]
    for name, wert in (("blend_method", "HASHED"), ("shadow_method", "HASHED"), ("surface_render_method", "DITHERED"),
                       ("use_transparent_shadow", True), ("use_backface_culling", False)):
        try:
            setattr(mat, name, wert)
        except Exception:  # noqa: BLE001 · diese Einstellung kennt dieses Blender nicht
            pass
    o.data.materials.append(mat)


def lage(o, w, art):
    o.location = (w.get("x", 0.0), w.get("y", 0.0), w.get("z", 0.0))
    o.rotation_euler = (math.radians(w.get("drehx", 90.0 if art in ("text", "bild") else 0.0)), math.radians(w.get("drehy", 0.0)), math.radians(w.get("drehz", 0.0)))
    g = w.get("groesse", 1.0)
    o.scale = (g * w.get("gx", 1.0), g * w.get("gy", 1.0), g * w.get("gz", 1.0))


def baue(auftrag):
    plan, ziel = auftrag.get("plan"), auftrag.get("ziel")
    if not isinstance(plan, dict) or not isinstance(plan.get("teile"), list) or not isinstance(plan.get("szene"), dict) or len(plan["teile"]) > 40:
        ende("Der Entwurf hat nicht die erwartete Form.")
    if not isinstance(ziel, str) or not ziel.lower().endswith(".blend") or not os.path.isabs(ziel) or os.path.exists(ziel):
        ende("Das Ziel der neuen Szene ist nicht gültig.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene if bpy.context.scene is not None else bpy.data.scenes.new("Szene")
    s.name = "Szene"
    e = plan["szene"]
    r = s.render
    fps = int(e.get("fps", 30))
    r.fps, r.fps_base = fps, 1.0
    s.frame_start, s.frame_end = 1, max(1, int(round(float(e.get("sekunden", 5)) * fps)))
    s.frame_set(1)
    r.resolution_x, r.resolution_y = FORMATE.get(e.get("format"), FORMATE["fullhd"])
    r.resolution_percentage = 100
    try:
        r.engine = "CYCLES" if e.get("engine", "cycles") == "cycles" else eevee_name()
    except TypeError:
        hinweise.append("Die gewünschte Renderengine kennt dieses Blender nicht; die Szene behält die Vorgabe.")
    a_samples(s, None, {"wert": e.get("samples", 48)})
    # 14.2.1 · Neue Szenen rechnen mit der Grafikkarte, wenn Blender eine findet (sonst von selbst mit dem Prozessor).
    # Ohne diese Zeile gilt die Werkseinstellung «Prozessor»: ein Bild in Full HD brauchte Minuten statt Sekunden.
    try:
        s.cycles.device = "GPU"
    except Exception:  # noqa: BLE001 · Cycles nicht verfügbar
        pass
    schnell(s)
    a_welt(s, None, {"farbe": e.get("hintergrund", "#10131c"), "staerke": e.get("hintergrundstaerke", 1.0)})
    objekte = {}
    geladen = {}  # eigene Bilder dieser Szene: Pfad → Bild (dasselbe Bild darf mehrfach vorkommen)
    for nr, t in enumerate(plan["teile"], 1):
        art, name, w = (t.get("art"), t.get("name"), t.get("werte")) if isinstance(t, dict) else (None, None, None)
        if not isinstance(name, str) or not name or len(name) > 60 or name in objekte or not isinstance(w, dict):
            ende("Baustein %d hat nicht die erwartete Form." % nr)
        img = None
        if art in KOERPER:
            daten = netz(art, name, w)
        elif art == "bild":
            img = lade_bild(w.get("bild"), auftrag.get("bilder"), geladen)
            breite = float(w.get("breite", 2.0))
            daten = bild_netz(name, breite, breite * img.size[1] / img.size[0])
        elif art == "text":
            daten = bpy.data.curves.new(name, "FONT")
            daten.body = str(w.get("text", ""))[:200]
            daten.align_x, daten.align_y = "CENTER", "CENTER"
            daten.extrude = w.get("tiefe", 0.0) / 2.0
        elif art == "licht":
            daten = bpy.data.lights.new(name, LICHTARTEN.get(w.get("lichtart", "punkt"), "POINT"))
            daten.energy = w.get("staerke", 3.0 if daten.type == "SUN" else 1000.0)
        elif art == "kamera":
            daten = bpy.data.cameras.new(name)
            daten.lens = w.get("brennweite", 50.0)
        else:
            ende("Baustein %d ist unbekannt." % nr)
        o = bpy.data.objects.new(name, daten)
        s.collection.objects.link(o)
        lage(o, w, art)
        if art in KOERPER or art == "text":
            stoff = {k: w[k] for k in STOFF if k in w}
            stoff.setdefault("farbe", "#c8c8c8")
            a_material(s, o, stoff)
        elif art == "bild":
            bild_material(o, img, w)
        elif art == "licht":
            a_licht(s, o, {k: w[k] for k in ("farbe", "radius") if k in w})
        objekte[name] = (o, art, w)
    for o, art, w in objekte.values():
        if "ziel" not in w:
            continue
        if w["ziel"] not in objekte or objekte[w["ziel"]][0] is o:
            ende("Das Ziel «%s» gibt es im Entwurf nicht." % str(w["ziel"])[:60])
        if art == "kamera" and w.get("runden"):
            a_kamerakreis(s, o, {"ziel": objekte[w["ziel"]][0].name, "runden": w["runden"]})
        elif art in ("kamera", "licht"):
            blicke_auf(o, objekte[w["ziel"]][0])
    kameras = [o for o, art, w in objekte.values() if art == "kamera"]
    if len(kameras) != 1:
        ende("Der Entwurf braucht genau eine Kamera.")
    s.camera = kameras[0]
    # Etappe 14.2 · Bewegungen des Entwurfs als Keyframes; sie werden mit der Szene gespeichert.
    wende_an(s, plan.get("bewegungen"), BEWEGT)
    blick_fest(s)
    s.frame_set(1)
    os.makedirs(os.path.dirname(ziel), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=ziel, check_existing=False, compress=True)
    if not os.path.isfile(ziel):
        ende("Blender hat die neue Szene nicht gespeichert.")
    melde({"neu": ziel, "objekte": len(objekte), "hinweise": hinweise[:8]})

# ───────────── Etappe 14.3 · geprüftes Python-Skript für eine neue Szene ─────────────
MAX_BILDER_SKRIPT = 3600
MAX_KANTE_SKRIPT = 3840


def skript(auftrag):
    # Ablauf: prüfen (blender143.py, Erlaubnisliste) → in leerer Szene im Arbeitsspeicher ausführen → Zustand nachprüfen →
    # entweder ein Vorschaubild rendern (es entsteht keine .blend-Datei) oder die Szene als neue Datei am Ziel des Servers ablegen.
    # Das Skript selbst kann weder speichern noch rendern noch Dateien lesen; das tun nur die festen Zeilen hier.
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    sys.dont_write_bytecode = True  # kein __pycache__ im Programmordner
    import random
    import blender143
    quelle, ziel, zweck = auftrag.get("skript"), auftrag.get("ziel"), auftrag.get("zweck")
    if zweck not in ("vorschau", "speichern") or not isinstance(ziel, str) or not os.path.isabs(ziel) or os.path.exists(ziel):
        ende("Der Auftrag für das Skript ist nicht gültig.")
    if not ziel.lower().endswith(".png" if zweck == "vorschau" else ".blend"):
        ende("Das Ziel für das Skript ist nicht gültig.")
    verstoesse = blender143.pruefe(quelle)
    if verstoesse:
        melde({"verstoesse": verstoesse[:20]})
        ende("Das Skript verstösst gegen die Sicherheitsregeln und wurde nicht ausgeführt. " + " ".join(verstoesse[:4]))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(143)  # Vorschau und Speichern führen das Skript je einmal aus; mit festem Startwert entsteht beide Male dieselbe Szene
    ausgabe = []
    try:
        blender143.fuehre_aus(quelle, ausgabe)
    except blender143.SkriptFehler as e:
        melde({"ausgabe": ausgabe})
        ende(str(e)[:500])
    if bpy.data.filepath:
        ende("Das Skript hat eine Datei geöffnet oder gespeichert. Das ist nicht erlaubt.")
    for t in list(bpy.data.texts):
        bpy.data.texts.remove(t)
    for lib in list(bpy.data.libraries):
        ende("Das Skript hat eine fremde Datei eingebunden. Das ist nicht erlaubt.")
    s = bpy.context.scene
    if s is None:
        ende("Nach dem Skript gibt es keine Szene mehr.")
    if s.camera is None:
        kameras = [o for o in s.objects if o.type == "CAMERA"]
        if not kameras:
            ende("Das Skript hat keine Kamera angelegt. Die Szene braucht eine Kamera (scene.camera).")
        s.camera = kameras[0]
        hinweise.append("Das Skript hat keine aktive Kamera gesetzt; das Studio nimmt «%s»." % s.camera.name[:60])
    r = s.render
    if s.frame_end < s.frame_start:
        s.frame_end = s.frame_start
    if s.frame_end - s.frame_start + 1 > MAX_BILDER_SKRIPT:
        s.frame_end = s.frame_start + MAX_BILDER_SKRIPT - 1
        hinweise.append("Die Szene wurde auf %d Bilder gekürzt." % MAX_BILDER_SKRIPT)
    if r.resolution_x > MAX_KANTE_SKRIPT or r.resolution_y > MAX_KANTE_SKRIPT:
        r.resolution_x, r.resolution_y = 1920, 1080
        hinweise.append("Die Auflösung war grösser als 4K und wurde auf Full HD gesetzt.")
    r.resolution_percentage = 100
    r.filepath = ""
    r.use_border = False
    for o in bpy.data.objects:  # Zeitlupe für Simulationen nie auf der Platte zwischenspeichern
        for m in getattr(o, "modifiers", []):
            pc = getattr(m, "point_cache", None)
            if pc is not None and getattr(pc, "use_disk_cache", False):
                pc.use_disk_cache = False
    if r.engine == "CYCLES":
        try:
            s.cycles.device = "GPU"
        except Exception:  # noqa: BLE001
            pass
        if s.cycles.samples > 256:
            s.cycles.samples = 256
            hinweise.append("Mehr als 256 Samples rechnet das Studio für Skript-Szenen nicht; gesetzt sind 256.")
        schnell(s)
    inhalt = {"objekte": len(s.objects), "start": s.frame_start, "ende": s.frame_end, "fps": int(round(r.fps / (r.fps_base or 1.0))),
              "breite": r.resolution_x, "hoehe": r.resolution_y, "engine": "cycles" if r.engine == "CYCLES" else "eevee",
              "samples": int(s.cycles.samples) if r.engine == "CYCLES" else None, "kamera": s.camera.name[:60]}
    if zweck == "speichern":
        s.frame_set(s.frame_start)
        os.makedirs(os.path.dirname(ziel), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=ziel, check_existing=False, compress=True)
        if not os.path.isfile(ziel):
            ende("Blender hat die neue Szene nicht gespeichert.")
        melde({"neu": ziel, "inhalt": inhalt, "hinweise": hinweise[:8], "ausgabe": ausgabe})
        return
    bild_nr = auftrag.get("bild")
    bild_nr = int(bild_nr) if isinstance(bild_nr, (int, float)) and s.frame_start <= int(bild_nr) <= s.frame_end else s.frame_start
    r.resolution_percentage = 50
    r.use_file_extension = True
    r.use_overwrite = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.filepath = ziel
    rechengeraet(s, "datei")
    s.frame_set(bild_nr)
    bpy.ops.render.render(write_still=True, scene=s.name)
    if not os.path.isfile(ziel):
        ende("Blender hat kein Bild geschrieben.")
    melde({"fertig": ziel, "bild": bild_nr, "breite": int(r.resolution_x / 2), "hoehe": int(r.resolution_y / 2), "inhalt": inhalt, "hinweise": hinweise[:8], "ausgabe": ausgabe})


def haupt():
    if "--" not in sys.argv:
        ende("Auftragsdatei fehlt.")
    with open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8") as f:
        auftrag = json.load(f)
    if auftrag.get("art") == "neu":
        # Neue Szene: Blender läuft ohne Datei. Ist doch eine geladen, stimmt der Aufruf nicht.
        if bpy.data.filepath:
            ende("Für eine neue Szene darf keine Datei geöffnet sein.")
        baue(auftrag)
        return
    if auftrag.get("art") == "skript":
        if bpy.data.filepath:
            ende("Für eine neue Szene darf keine Datei geöffnet sein.")
        skript(auftrag)
        return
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
