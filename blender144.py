# Etappe 14.4 · Studio-Bausteine für Skripte: das Modul «kodini».
# Fester Code des Studios (kein Text von Claude). Ein geprüftes Skript lädt ihn mit «import kodini» und bekommt
# damit in wenigen Zeilen, was eine Szene professionell wirken lässt: Einstellungen der Szene, Studiolicht,
# Rundhorizont, Hintergrund, Materialvorlagen, abgerundete Kanten, Kamera mit Schärfentiefe, gleichmässige und
# nahtlos wiederholte Bewegung.
# Sicherheitsregeln wie für jedes Skript: Dieses Modul liest und schreibt keine Datei, nutzt kein Netz, ruft keine
# Systembefehle und ändert keine Einstellungen von Blender. Es arbeitet nur mit bpy.data und der aktuellen Szene.
# Skripte sehen nicht dieses Modul selbst, sondern nur die Sammlung API am Ende der Datei (ohne bpy, ohne math).
import math
from types import SimpleNamespace

import bpy
from mathutils import Vector

FORMATE = {"hd": (1280, 720), "fullhd": (1920, 1080), "uhd": (3840, 2160), "hoch": (1080, 1920), "quadrat": (1080, 1080)}

# Materialvorlagen: Grundfarbe (linear), Metall, Rauheit und Zusätze des Standard-Shaders (Principled BSDF).
VORLAGEN = {
    "gold": {"farbe": (1.0, 0.72, 0.22), "metall": 1.0, "rauheit": 0.22},
    "chrom": {"farbe": (0.9, 0.9, 0.92), "metall": 1.0, "rauheit": 0.06},
    "stahl": {"farbe": (0.55, 0.56, 0.58), "metall": 1.0, "rauheit": 0.32},
    "gusseisen": {"farbe": (0.10, 0.10, 0.11), "metall": 1.0, "rauheit": 0.62},
    "aluminium": {"farbe": (0.80, 0.81, 0.83), "metall": 1.0, "rauheit": 0.38, "richtung": 0.7},
    "kupfer": {"farbe": (0.93, 0.45, 0.28), "metall": 1.0, "rauheit": 0.25},
    "messing": {"farbe": (0.89, 0.70, 0.33), "metall": 1.0, "rauheit": 0.28},
    "lack": {"farbe": (0.55, 0.02, 0.02), "metall": 0.0, "rauheit": 0.35, "klarlack": 1.0},
    "kunststoff": {"farbe": (0.08, 0.20, 0.55), "metall": 0.0, "rauheit": 0.28},
    "kunststoff_matt": {"farbe": (0.16, 0.17, 0.19), "metall": 0.0, "rauheit": 0.72},
    "gummi": {"farbe": (0.015, 0.015, 0.015), "metall": 0.0, "rauheit": 0.88},
    "keramik": {"farbe": (0.86, 0.85, 0.82), "metall": 0.0, "rauheit": 0.18, "klarlack": 0.6},
    "glas": {"farbe": (0.95, 0.98, 1.0), "metall": 0.0, "rauheit": 0.03, "durchlass": 1.0, "ior": 1.45},
    "leuchtend": {"farbe": (1.0, 0.45, 0.08), "metall": 0.0, "rauheit": 0.5, "leuchten": 8.0},
}

# Lichtstimmungen: Farbe und Anteil von Führung, Aufhellung und Kante.
STIMMUNGEN = {
    "neutral": {"fuehrung": ((1.0, 0.98, 0.95), 1.0), "aufhellung": ((0.92, 0.96, 1.0), 0.35), "kante": ((1.0, 1.0, 1.0), 0.8)},
    "warm": {"fuehrung": ((1.0, 0.86, 0.68), 1.0), "aufhellung": ((1.0, 0.93, 0.84), 0.30), "kante": ((1.0, 0.78, 0.55), 0.9)},
    "kuehl": {"fuehrung": ((0.82, 0.90, 1.0), 1.0), "aufhellung": ((0.70, 0.82, 1.0), 0.30), "kante": ((0.60, 0.80, 1.0), 1.0)},
    "dramatisch": {"fuehrung": ((1.0, 0.95, 0.88), 1.3), "aufhellung": ((0.60, 0.70, 1.0), 0.06), "kante": ((1.0, 0.90, 0.80), 1.6)},
}


def _zahl(x, vorgabe, tief, hoch):
    try:
        x = float(x)
    except (TypeError, ValueError):
        return vorgabe
    if x != x:  # NaN
        return vorgabe
    return min(hoch, max(tief, x))


def _punkt(p, vorgabe=(0.0, 0.0, 0.0)):
    try:
        werte = [float(v) for v in p]
    except (TypeError, ValueError):
        return Vector(vorgabe)
    if len(werte) != 3 or any(v != v or abs(v) > 1e6 for v in werte):
        return Vector(vorgabe)
    return Vector(werte)


def _farbe(f, vorgabe):
    # (r, g, b) mit Werten 0 bis 1 (linear) oder "#rrggbb" (wie am Bildschirm gewählt, wird umgerechnet).
    if isinstance(f, str):
        t = f.strip().lstrip("#")
        if len(t) == 6:
            try:
                srgb = [int(t[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
            except ValueError:
                return tuple(vorgabe)
            return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)
        return tuple(vorgabe)
    try:
        werte = [min(1.0, max(0.0, float(v))) for v in f][:3]
    except (TypeError, ValueError):
        return tuple(vorgabe)
    return tuple(werte) if len(werte) == 3 else tuple(vorgabe)


def _name(n, vorgabe):
    return n.strip()[:60] if isinstance(n, str) and n.strip() else vorgabe


def _szene():
    return bpy.context.scene


def _liste(objekte):
    if objekte is None:
        return []
    if isinstance(objekte, (list, tuple, set)):
        return [o for o in objekte if isinstance(o, bpy.types.Object)]
    return [objekte] if isinstance(objekte, bpy.types.Object) else []


def _setze(knoten, eingang, wert):
    e = knoten.inputs.get(eingang)
    if e is not None:
        e.default_value = wert


def _shader(mat):
    mat.use_nodes = True
    for k in mat.node_tree.nodes:
        if k.type == "BSDF_PRINCIPLED":
            return k
    return None


def szene(sekunden=6.0, fps=30, format="fullhd", samples=48):  # noqa: A002 · «format» ist das Wort der Oberfläche
    """Szene einstellen: Dauer, Bildrate, Format, Cycles. Liefert die Szene."""
    s = _szene()
    r = s.render
    fps = int(_zahl(fps, 30, 1, 120))
    r.fps, r.fps_base = fps, 1.0
    s.frame_start = 1
    s.frame_end = max(1, min(3600, int(round(_zahl(sekunden, 6.0, 0.04, 600.0) * fps))))
    r.resolution_x, r.resolution_y = FORMATE.get(format if isinstance(format, str) else "", FORMATE["fullhd"])
    r.resolution_percentage = 100
    r.engine = "CYCLES"
    s.cycles.samples = int(_zahl(samples, 48, 1, 256))
    try:
        s.view_settings.view_transform = "AgX"
        s.view_settings.look = "AgX - Medium High Contrast"
    except Exception:  # noqa: BLE001 · diese Farbansicht kennt dieses Blender nicht
        pass
    s.frame_set(1)
    return s


def bild(sekunde):
    """Bildnummer zu einer Zeit in Sekunden (Sekunde 0 ist Bild 1)."""
    s = _szene()
    return int(round(_zahl(sekunde, 0.0, 0.0, 3600.0) * s.render.fps / (s.render.fps_base or 1.0))) + 1


def hintergrund(farbe=(0.012, 0.014, 0.02), oben=None, staerke=1.0):
    """Hintergrund der Szene: eine Farbe oder, mit «oben», ein Verlauf von unten nach oben im Bild."""
    s = _szene()
    welt = bpy.data.worlds.new("Kodini Hintergrund")
    welt.use_nodes = True
    s.world = welt
    baum = welt.node_tree
    hg = next((k for k in baum.nodes if k.type == "BACKGROUND"), None)
    if hg is None:
        return welt
    unten = _farbe(farbe, (0.012, 0.014, 0.02))
    hg.inputs[0].default_value = (*unten, 1.0)
    hg.inputs[1].default_value = _zahl(staerke, 1.0, 0.0, 50.0)
    if oben is not None:
        koord = baum.nodes.new("ShaderNodeTexCoord")
        teil = baum.nodes.new("ShaderNodeSeparateXYZ")
        rampe = baum.nodes.new("ShaderNodeValToRGB")
        rampe.color_ramp.elements[0].color = (*unten, 1.0)
        rampe.color_ramp.elements[1].color = (*_farbe(oben, unten), 1.0)
        baum.links.new(koord.outputs["Window"], teil.inputs[0])
        baum.links.new(teil.outputs["Y"], rampe.inputs[0])
        baum.links.new(rampe.outputs[0], hg.inputs[0])
    return welt


def material(vorlage="stahl", farbe=None, objekt=None, rauheit=None, name=None):
    """Material aus einer Vorlage (siehe vorlagen()). «farbe» ersetzt die Grundfarbe, «objekt» (eines oder eine Liste) bekommt es gleich zugewiesen."""
    v = VORLAGEN.get(vorlage if isinstance(vorlage, str) else "", VORLAGEN["stahl"])
    mat = bpy.data.materials.new(_name(name, "Kodini " + (vorlage if isinstance(vorlage, str) and vorlage in VORLAGEN else "stahl")))
    k = _shader(mat)
    if k is not None:
        grund = _farbe(farbe, v["farbe"]) if farbe is not None else v["farbe"]
        _setze(k, "Base Color", (*grund, 1.0))
        _setze(k, "Metallic", v["metall"])
        _setze(k, "Roughness", _zahl(rauheit, v["rauheit"], 0.0, 1.0) if rauheit is not None else v["rauheit"])
        if "klarlack" in v:
            _setze(k, "Coat Weight", v["klarlack"])
            _setze(k, "Coat Roughness", 0.05)
        if "durchlass" in v:
            _setze(k, "Transmission Weight", v["durchlass"])
            _setze(k, "IOR", v.get("ior", 1.45))
        if "richtung" in v:
            _setze(k, "Anisotropic", v["richtung"])
        if "leuchten" in v:
            _setze(k, "Emission Color", (*grund, 1.0))
            _setze(k, "Emission Strength", v["leuchten"])
    for o in _liste(objekt):
        if hasattr(o.data, "materials"):
            o.data.materials.clear()
            o.data.materials.append(mat)
    return mat


def vorlagen():
    """Namen aller Materialvorlagen."""
    return sorted(VORLAGEN)


def glatt(objekt, stufen=0):
    """Glatte Schattierung; mit stufen 1 bis 3 zusätzlich feiner unterteilt (rundere Form)."""
    for o in _liste(objekt):
        if o.type != "MESH":
            continue
        for f in o.data.polygons:
            f.use_smooth = True
        n = int(_zahl(stufen, 0, 0, 3))
        if n:
            m = o.modifiers.new("Kodini Glatt", "SUBSURF")
            m.levels = m.render_levels = n
    return objekt


def kanten(objekt, radius=0.02, segmente=3):
    """Kanten abrunden (Bevel) und sauber schattieren. Wirkt auf harte Kanten ab 30 Grad."""
    for o in _liste(objekt):
        if o.type != "MESH":
            continue
        m = o.modifiers.new("Kodini Kanten", "BEVEL")
        m.width = _zahl(radius, 0.02, 0.0005, 5.0)
        m.segments = int(_zahl(segmente, 3, 1, 8))
        m.limit_method = "ANGLE"
        m.angle_limit = math.radians(30)
        try:
            m.harden_normals = True
        except Exception:  # noqa: BLE001
            pass
        for f in o.data.polygons:
            f.use_smooth = True
        try:
            w = o.modifiers.new("Kodini Normalen", "WEIGHTED_NORMAL")
            w.keep_sharp = True
        except Exception:  # noqa: BLE001
            pass
    return objekt


def boden(farbe=(0.05, 0.052, 0.06), glanz=0.6, radius=14.0, name=None):
    """Rundhorizont: ebener Boden, der rundum weich in eine Wand übergeht (keine sichtbare Kante, gleich aus welcher Richtung). Kamera und Lichter gehören nach innen."""
    s = _szene()
    r = _zahl(radius, 14.0, 2.0, 200.0)
    kehle, hoch, rund, bogen = r * 0.35, r * 1.2, 64, 12
    profil = [(0.0, 0.0), (r * 0.5, 0.0), (r, 0.0)]
    for i in range(1, bogen + 1):
        w = math.pi / 2 * i / bogen
        profil.append((r + kehle * math.sin(w), kehle * (1.0 - math.cos(w))))
    profil.append((r + kehle, hoch))
    ecken, flaechen = [(0.0, 0.0, 0.0)], []
    for abstand, z in profil[1:]:
        for j in range(rund):
            w = 2 * math.pi * j / rund
            ecken.append((abstand * math.cos(w), abstand * math.sin(w), z))
    for j in range(rund):
        flaechen.append((0, 1 + j, 1 + (j + 1) % rund))
    for ring in range(len(profil) - 2):
        a, b = 1 + ring * rund, 1 + (ring + 1) * rund
        for j in range(rund):
            k = (j + 1) % rund
            flaechen.append((a + j, b + j, b + k, a + k))
    netz = bpy.data.meshes.new(_name(name, "Kodini Boden"))
    netz.from_pydata(ecken, [], flaechen)
    netz.update()
    for f in netz.polygons:
        f.use_smooth = True
    o = bpy.data.objects.new(netz.name, netz)
    s.collection.objects.link(o)
    mat = bpy.data.materials.new("Kodini Boden")
    k = _shader(mat)
    if k is not None:
        _setze(k, "Base Color", (*_farbe(farbe, (0.05, 0.052, 0.06)), 1.0))
        _setze(k, "Roughness", 0.7 - 0.6 * _zahl(glanz, 0.6, 0.0, 1.0))
    netz.materials.append(mat)
    return o


def _blick(o, ziel):
    richtung = ziel - o.location
    if richtung.length > 1e-6:
        o.rotation_euler = richtung.to_track_quat("-Z", "Y").to_euler()


def studiolicht(stimmung="neutral", ziel=(0.0, 0.0, 1.0), abstand=6.0, staerke=1.0, drehung=0.0):
    """Drei Flächenlichter (Führung, Aufhellung, Kante), gerichtet auf «ziel». Die Kamera steht dabei vorn (bei −Y); «drehung» in Grad dreht den ganzen Aufbau um das Ziel."""
    s = _szene()
    st = STIMMUNGEN.get(stimmung if isinstance(stimmung, str) else "", STIMMUNGEN["neutral"])
    mitte, d = _punkt(ziel, (0.0, 0.0, 1.0)), _zahl(abstand, 6.0, 0.5, 200.0)
    faktor = _zahl(staerke, 1.0, 0.0, 50.0) * (d / 6.0) ** 2
    dreh = math.radians(_zahl(drehung, 0.0, -3600.0, 3600.0))
    # Winkel um das Ziel (0° = vorn bei −Y, positiv = nach rechts), Höhe als Anteil des Abstands, Grösse, Watt bei 6 m
    aufbau = (("fuehrung", "Kodini Führung", -40.0, 0.75, 0.6, 1400.0), ("aufhellung", "Kodini Aufhellung", 55.0, 0.30, 1.0, 1400.0),
              ("kante", "Kodini Kante", 155.0, 0.85, 0.45, 1400.0))
    aus = []
    for rolle, name, winkel, hoehe, groesse, watt in aufbau:
        farbe, anteil = st[rolle]
        w = math.radians(winkel) + dreh
        licht = bpy.data.lights.new(name, "AREA")
        licht.shape = "DISK"
        licht.size = d * groesse
        licht.energy = watt * anteil * faktor
        licht.color = farbe
        o = bpy.data.objects.new(name, licht)
        o.location = mitte + Vector((math.sin(w) * d, -math.cos(w) * d, hoehe * d))
        _blick(o, mitte)
        s.collection.objects.link(o)
        aus.append(o)
    return aus


def kamera(ort=(7.0, -9.0, 4.0), blick=(0.0, 0.0, 1.0), brennweite=50.0, schaerfe=False, blende=2.8, name=None):
    """Kamera anlegen und zur Kamera der Szene machen. Sie blickt auf den festen Punkt «blick». Mit schaerfe=True liegt die Schärfe auf diesem Punkt und der Hintergrund wird weich."""
    s = _szene()
    daten = bpy.data.cameras.new(_name(name, "Kodini Kamera"))
    daten.lens = _zahl(brennweite, 50.0, 8.0, 400.0)
    o = bpy.data.objects.new(daten.name, daten)
    o.location = _punkt(ort, (7.0, -9.0, 4.0))
    s.collection.objects.link(o)
    punkt = bpy.data.objects.new("Kodini Blick", None)
    punkt.location = _punkt(blick, (0.0, 0.0, 1.0))
    punkt.empty_display_size = 0.3
    punkt.hide_render = True
    s.collection.objects.link(punkt)
    c = o.constraints.new("TRACK_TO")
    c.name = "Kodini Ziel"
    c.target = punkt
    c.track_axis, c.up_axis = "TRACK_NEGATIVE_Z", "UP_Y"
    if schaerfe:
        daten.dof.use_dof = True
        daten.dof.focus_object = punkt
        daten.dof.aperture_fstop = _zahl(blende, 2.8, 0.5, 64.0)
    s.camera = o
    return o


def _kurven(o):
    ad = o.animation_data
    if ad is None or ad.action is None:
        return []
    ebenen = getattr(ad.action, "layers", None)
    platz = getattr(ad, "action_slot", None)
    if ebenen is not None and platz is not None:  # ab Blender 4.4
        aus = []
        for ebene in ebenen:
            for streifen in ebene.strips:
                sack = streifen.channelbag(platz)
                if sack is not None:
                    aus.extend(sack.fcurves)
        return aus
    alt = getattr(ad.action, "fcurves", None)
    return list(alt) if alt is not None else []


def linear(objekt):
    """Alle Stützen der Animation gleichmässig verbinden (kein Anfahren und Abbremsen). Für Drehungen und Mechanik."""
    for o in _liste(objekt):
        for ding in (o, o.data):
            if ding is None:
                continue
            for kurve in _kurven(ding):
                for p in kurve.keyframe_points:
                    p.interpolation = "LINEAR"
    return objekt


def schleife(objekt):
    """Die Animation wiederholt sich nach der letzten Stütze nahtlos (die letzte Stütze muss dem Anfang entsprechen)."""
    for o in _liste(objekt):
        for ding in (o, o.data):
            if ding is None:
                continue
            for kurve in _kurven(ding):
                if not any(m.type == "CYCLES" for m in kurve.modifiers):
                    kurve.modifiers.new("CYCLES")
    return objekt


def leer(name="Gruppe", ort=(0.0, 0.0, 0.0)):
    """Unsichtbares Hilfsobjekt, zum Beispiel als gemeinsames Elternteil (objekt.parent = …) oder als Drehpunkt."""
    o = bpy.data.objects.new(_name(name, "Gruppe"), None)
    o.location = _punkt(ort)
    o.hide_render = True
    _szene().collection.objects.link(o)
    return o


# Nur das sehen Skripte als «kodini». Keine Module, keine Hilfsfunktionen mit Unterstrich.
API = SimpleNamespace(szene=szene, bild=bild, hintergrund=hintergrund, material=material, vorlagen=vorlagen, glatt=glatt,
                      kanten=kanten, boden=boden, studiolicht=studiolicht, kamera=kamera, linear=linear, schleife=schleife, leer=leer)
