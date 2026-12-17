# Etappe 14.3 · Prüfung und Ausführung von Python-Skripten, die Claude (oder der Nutzer) für eine NEUE Szene schreibt.
# Reines Python ohne bpy, damit die Tests die Prüfung auch ohne Blender ausführen können.
#
# Sicherheitsregeln des Projekts (Kodini, 17.12.2026), die diese Datei durchsetzt:
#   kein Internet, kein Netzwerk, keine Downloads, keine Installation, keine Registrierung, kein Autostart,
#   keine Systembefehle, keine Dateioperationen durch das Skript, kein Überschreiben bestehender Dateien.
#
# Zwei Schichten:
#   1. pruefe(quelle): liest das Skript als Syntaxbaum (ast) und lässt nur durch, was auf der Erlaubnisliste steht.
#      Was nicht ausdrücklich erlaubt ist, wird abgelehnt, bevor eine einzige Zeile läuft.
#   2. fuehre_aus(quelle): führt das geprüfte Skript mit einem kleinen Satz eingebauter Funktionen aus. open, eval,
#      exec, getattr und ein freies import gibt es darin nicht.
# Das Skript selbst speichert nie. Speichern und Rendern übernimmt nur das feste Skript blender120.py.
import ast

MAX_ZEICHEN = 40000
MAX_KNOTEN = 20000

# Module, die ein Skript laden darf. Alles andere (os, sys, subprocess, socket, urllib, winreg, ctypes …) ist gesperrt.
MODULE = ("bpy", "bmesh", "mathutils", "math", "random", "colorsys", "itertools")
UNTERMODULE = ("mathutils.noise", "mathutils.geometry")
# Von bpy sind nur diese drei Bereiche erreichbar (kein bpy.app, bpy.utils, bpy.path, bpy.types, bpy.msgbus).
BPY_BEREICHE = ("data", "context", "ops")
# Gruppen von Blender-Befehlen (bpy.ops.<gruppe>.<name>), die ein Skript rufen darf. Nicht dabei: wm (Dateien öffnen,
# speichern, anhängen), preferences, extensions, script, render, import/export, image, sound, font, text, file, screen.
OPS = ("mesh", "object", "transform", "curve", "surface", "material", "node", "anim", "action", "armature", "pose",
       "uv", "collection", "world", "constraint", "lattice", "mball", "geometry", "graph", "nla", "marker", "rigidbody",
       "particle", "curves", "pointcloud", "grease_pencil", "gpencil")
# Befehle, deren Name eines dieser Wörter enthält, schreiben oder lesen Dateien und bleiben gesperrt.
OPS_WOERTER = ("bake", "export", "import", "save", "open", "load", "cache", "render", "script", "python", "url",
               "install", "fluid", "quick_smoke", "quick_liquid", "quick_explode", "append", "library")
# Attribute, die es in einem Skript nirgends geben darf, gleich an welchem Objekt.
ATTRIBUTE = frozenset((
    # Dateien und Pfade
    "filepath", "filepath_raw", "filepath_from_user", "directory", "files", "load", "load_from_file", "save",
    "save_render", "save_as", "write", "pack", "unpack", "pack_all", "unpack_all", "libraries", "library",
    "cache_directory", "use_disk_cache", "use_external", "frame_path", "tempdir", "temp_directory",
    "new_movie", "new_sound", "new_image", "new_clip", "sequence_editor", "sequence_editor_create",
    # eingebettete Skripte und Python, das später von selbst laufen würde
    "texts", "driver_add", "driver_remove", "drivers", "expression", "use_module", "handlers", "timers",
    "driver_namespace", "script", "bytecode",
    # Einstellungen, Programm und Umgebung
    "preferences", "window_manager", "clipboard", "app", "utils", "types", "msgbus", "path", "props", "system",
    "addons", "extensions", "binary_path", "as_pointer",
))
# Namen, die ein Skript nicht verwenden darf (zusätzlich fehlen sie beim Ausführen ohnehin).
NAMEN = frozenset((
    "eval", "exec", "compile", "open", "input", "getattr", "setattr", "delattr", "globals", "locals",
    "vars", "dir", "breakpoint", "help", "exit", "quit", "memoryview", "super", "classmethod", "staticmethod",
    "property", "bytearray", "bytes",
))
# Attribute, deren Name eines dieser Wörter enthält, haben mit Dateien zu tun (zum Beispiel scene.alembic_export).
ATTRIBUT_WOERTER = ("export", "import", "save", "load", "bake", "filepath", "directory", "open", "cache_file", "unpack")
# Aufrufe mit diesen Schlüsselwörtern würden einem Blender-Befehl einen Dateipfad mitgeben.
SCHLUESSEL = frozenset(("filepath", "directory", "files", "filename", "filepath_raw"))
# Zeichenketten, die auf einen Umweg hindeuten.
TEXTE = ("__", "ShaderNodeScript", "FLUID")

ERLAUBTE_KNOTEN = (
    ast.Module, ast.Expr, ast.Assign, ast.AugAssign, ast.AnnAssign, ast.For, ast.While, ast.If, ast.With, ast.withitem,
    ast.FunctionDef, ast.Return, ast.Pass, ast.Break, ast.Continue, ast.Delete, ast.Try, ast.ExceptHandler, ast.Raise,
    ast.Import, ast.ImportFrom, ast.alias, ast.Global, ast.Nonlocal, ast.Assert,
    ast.BoolOp, ast.BinOp, ast.UnaryOp, ast.Lambda, ast.IfExp, ast.Dict, ast.Set, ast.ListComp, ast.SetComp,
    ast.DictComp, ast.GeneratorExp, ast.comprehension, ast.Compare, ast.Call, ast.keyword, ast.FormattedValue,
    ast.JoinedStr, ast.Constant, ast.Attribute, ast.Subscript, ast.Starred, ast.Name, ast.List, ast.Tuple, ast.Slice,
    ast.arguments, ast.arg, ast.NamedExpr,
    ast.Load, ast.Store, ast.Del, ast.And, ast.Or, ast.Add, ast.Sub, ast.Mult, ast.MatMult, ast.Div, ast.Mod, ast.Pow,
    ast.LShift, ast.RShift, ast.BitOr, ast.BitXor, ast.BitAnd, ast.FloorDiv, ast.Invert, ast.Not, ast.UAdd, ast.USub,
    ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE, ast.Is, ast.IsNot, ast.In, ast.NotIn,
)


def pruefe(quelle):
    """Liefert eine Liste von Verstössen (Texte mit Zeilennummer). Leere Liste = das Skript darf laufen."""
    if not isinstance(quelle, str) or not quelle.strip():
        return ["Das Skript ist leer."]
    if len(quelle) > MAX_ZEICHEN:
        return ["Das Skript ist länger als %d Zeichen." % MAX_ZEICHEN]
    if "\x00" in quelle:
        return ["Das Skript enthält unzulässige Zeichen."]
    try:
        baum = ast.parse(quelle, mode="exec")
    except (SyntaxError, ValueError, RecursionError, MemoryError) as e:
        return ["Zeile %s: Das Skript ist kein gültiges Python (%s)." % (getattr(e, "lineno", "?"), str(getattr(e, "msg", e))[:80])]
    aus = []

    def nein(knoten, text):
        z = "Zeile %d: %s" % (getattr(knoten, "lineno", 0), text)
        if z not in aus and len(aus) < 40:
            aus.append(z)

    eltern = {}
    zahl = 0
    for k in ast.walk(baum):
        zahl += 1
        for kind in ast.iter_child_nodes(k):
            eltern[kind] = k
    if zahl > MAX_KNOTEN:
        return ["Das Skript ist zu umfangreich."]

    def name_ok(knoten, name):
        if name == "bpy" or name in NAMEN:
            nein(knoten, "Der Name «%s» ist hier nicht erlaubt." % name)
        elif name.startswith("__"):
            nein(knoten, "Namen mit zwei Unterstrichen am Anfang sind nicht erlaubt («%s»)." % name[:40])

    for k in ast.walk(baum):
        if not isinstance(k, ERLAUBTE_KNOTEN):
            nein(k, "«%s» ist in Skripten für das Studio nicht erlaubt." % type(k).__name__)
            continue
        if isinstance(k, ast.Import):
            for a in k.names:
                if a.name not in MODULE and a.name not in UNTERMODULE:
                    nein(k, "Das Modul «%s» darf nicht geladen werden. Erlaubt sind: %s." % (a.name[:40], ", ".join(MODULE)))
                elif a.name == "bpy" and a.asname not in (None, "bpy"):
                    nein(k, "bpy darf keinen anderen Namen bekommen.")
                elif a.asname and (a.asname.startswith("__") or a.asname in NAMEN or a.asname == "bpy") and a.name != "bpy":
                    nein(k, "Dieser Name für ein Modul ist nicht erlaubt.")
        elif isinstance(k, ast.ImportFrom):
            modul = k.module or ""
            if k.level or (modul not in MODULE and modul not in UNTERMODULE):
                nein(k, "Das Modul «%s» darf nicht geladen werden. Erlaubt sind: %s." % (modul[:40], ", ".join(MODULE)))
            elif modul == "bpy":
                nein(k, "Bitte «import bpy» schreiben, nicht «from bpy import …».")
            else:
                for a in k.names:
                    n = a.asname or a.name
                    if a.name == "*" or a.name.startswith("_") or n.startswith("__") or n in NAMEN or n == "bpy" or a.name in ATTRIBUTE:
                        nein(k, "«from %s import %s» ist nicht erlaubt." % (modul, a.name[:40]))
        elif isinstance(k, ast.Name):
            if k.id == "bpy":
                # bpy darf nur als Anfang von bpy.data…, bpy.context… oder bpy.ops.<gruppe>.<name>(…) stehen.
                v = eltern.get(k)
                if not (isinstance(v, ast.Attribute) and v.value is k and isinstance(k.ctx, ast.Load)):
                    nein(k, "bpy darf nur als bpy.data, bpy.context oder bpy.ops.… verwendet werden.")
                elif v.attr not in BPY_BEREICHE:
                    nein(k, "bpy.%s ist nicht erlaubt (nur bpy.data, bpy.context und bpy.ops)." % v.attr[:40])
                elif v.attr == "ops":
                    gruppe = eltern.get(v)
                    befehl = eltern.get(gruppe)
                    ruf = eltern.get(befehl)
                    if not (isinstance(gruppe, ast.Attribute) and gruppe.value is v and isinstance(befehl, ast.Attribute) and befehl.value is gruppe
                            and isinstance(ruf, ast.Call) and ruf.func is befehl):
                        nein(k, "Blender-Befehle müssen ausgeschrieben aufgerufen werden: bpy.ops.<gruppe>.<name>(…).")
                    elif gruppe.attr not in OPS:
                        nein(k, "Die Befehlsgruppe bpy.ops.%s ist gesperrt." % gruppe.attr[:40])
                    elif any(w in befehl.attr for w in OPS_WOERTER):
                        nein(k, "Der Befehl bpy.ops.%s.%s ist gesperrt." % (gruppe.attr, befehl.attr[:40]))
            else:
                name_ok(k, k.id)
        elif isinstance(k, ast.Attribute):
            if k.attr.startswith("_"):
                nein(k, "Attribute mit Unterstrich am Anfang sind nicht erlaubt («%s»)." % k.attr[:40])
            elif k.attr in ATTRIBUTE or any(w in k.attr for w in ATTRIBUT_WOERTER):
                nein(k, "«.%s» ist gesperrt (Dateien, Einstellungen oder eingebettete Skripte)." % k.attr)
        elif isinstance(k, ast.FunctionDef):
            name_ok(k, k.name)
            if k.decorator_list:
                nein(k, "Dekoratoren sind nicht erlaubt.")
        elif isinstance(k, ast.arg):
            name_ok(k, k.arg)
        elif isinstance(k, ast.keyword):
            if k.arg in SCHLUESSEL:
                nein(k.value, "Ein Aufruf mit «%s=» ist gesperrt (Dateipfad)." % k.arg)
        elif isinstance(k, ast.ExceptHandler):
            if k.name:
                name_ok(k, k.name)
        elif isinstance(k, (ast.Global, ast.Nonlocal)):
            for n in k.names:
                name_ok(k, n)
        elif isinstance(k, ast.Constant):
            if isinstance(k.value, (bytes, complex)):
                nein(k, "Diese Art von Wert ist nicht erlaubt.")
            elif isinstance(k.value, str):
                for t in TEXTE:
                    if t in k.value:
                        nein(k, "Der Text «%s» ist in Zeichenketten nicht erlaubt." % t)
    return aus


# Eingebaute Funktionen, die ein Skript beim Ausführen zur Verfügung hat.
_ERLAUBT = ("abs", "all", "any", "bool", "dict", "divmod", "enumerate", "filter", "float", "frozenset", "hasattr", "int", "isinstance",
            "iter", "len", "list", "map", "max", "min", "next", "pow", "range", "repr", "reversed", "round", "set",
            "slice", "sorted", "str", "sum", "tuple", "zip", "chr", "ord", "format",
            "True", "False", "None", "Exception", "ValueError", "TypeError", "KeyError", "IndexError", "RuntimeError",
            "AttributeError", "ZeroDivisionError", "StopIteration", "ArithmeticError", "LookupError", "AssertionError",
            "NameError", "OverflowError", "NotImplementedError", "ReferenceError")


class SkriptFehler(Exception):
    """Das Skript ist abgelehnt oder beim Ausführen gescheitert. Der Text ist für den Nutzer gedacht."""


def fuehre_aus(quelle, ausgabe=None):
    """Prüft das Skript und führt es aus. `ausgabe` (Liste) sammelt, was das Skript mit print schreibt."""
    verstoesse = pruefe(quelle)
    if verstoesse:
        raise SkriptFehler("Das Skript verstösst gegen die Sicherheitsregeln und wurde nicht ausgeführt. " + " ".join(verstoesse[:6]))
    import builtins
    echt = builtins.__import__

    def lade(name, globals=None, locals=None, fromlist=(), level=0):  # noqa: A002 · Signatur von __import__
        if level or (name not in MODULE and name not in UNTERMODULE):
            raise ImportError("Das Modul «%s» ist gesperrt." % str(name)[:40])
        return echt(name, globals, locals, fromlist, 0)

    def schreibe(*werte, **_):
        if ausgabe is not None and len(ausgabe) < 20:
            ausgabe.append(" ".join(str(w) for w in werte)[:200])

    sicher = {n: getattr(builtins, n) for n in _ERLAUBT if hasattr(builtins, n)}
    sicher["__import__"] = lade
    sicher["print"] = schreibe
    raum = {"__builtins__": sicher, "__name__": "kodini_skript"}
    try:
        exec(compile(quelle, "<Skript>", "exec"), raum)  # noqa: S102 · geprüftes Skript, eingeschränkte Umgebung
    except SkriptFehler:
        raise
    except BaseException as e:  # noqa: BLE001 · auch SystemExit und KeyboardInterrupt aus dem Skript abfangen
        zeile = None
        tb = e.__traceback__
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == "<Skript>":
                zeile = tb.tb_lineno
            tb = tb.tb_next
        raise SkriptFehler("Das Skript bricht ab%s: %s: %s" % (" in Zeile %d" % zeile if zeile else "", type(e).__name__, str(e)[:240])) from None


if __name__ == "__main__":
    # Für die Tests: liest ein Skript von der Standardeingabe und schreibt die Verstösse als JSON.
    import json
    import sys
    sys.stdout.write(json.dumps(pruefe(sys.stdin.read()), ensure_ascii=True))
