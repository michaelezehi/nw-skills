"""Python half of the lead scanner. Reads a file list on stdin, prints JSON. Never imports project code."""
import ast
import json
import pathlib
import re
import sys
import warnings

warnings.simplefilter("ignore")
root = pathlib.Path(sys.argv[1])
units, uses, skipped = [], [], []

HTTP = re.compile(r"^(requests|httpx|aiohttp|urllib)\b|^session\.(get|post|put|delete)$")
SQL_CALL = re.compile(r"(^|\.)(execute|executemany|fetch|fetchrow|fetchval|read_sql|scalars?)$")
ORM = re.compile(r"\.objects\.|\.query\.(filter|get|all|filter_by)|^(db|session)\.(query|get|add|scalar|scalars)\b")
ROUTE = re.compile(r"(^|\.)(route|get|post|put|patch|delete|api_view|websocket)$")
TASK = re.compile(r"(^|\.)(task|shared_task|actor|job)$")


def dotted(node):
    """a.b(x).c becomes 'a.b.c'."""
    parts = []
    while True:
        if isinstance(node, ast.Call):
            node = node.func
        elif isinstance(node, ast.Attribute):
            parts.append(node.attr)
            node = node.value
        elif isinstance(node, ast.Subscript):
            node = node.value
        else:
            break
    parts.append(node.id if isinstance(node, ast.Name) else "")
    return ".".join(reversed(parts))


def sql_text(call):
    for arg in call.args[:1]:
        if isinstance(arg, ast.Call) and arg.args:
            arg = arg.args[0]
        if isinstance(arg, ast.Constant) and isinstance(arg.value, str):
            return arg.value
        if isinstance(arg, ast.JoinedStr):
            return " ".join(v.value for v in arg.values if isinstance(v, ast.Constant))
    return ""


def whole(sql):
    return bool(re.search(r"\bselect\b.*\bfrom\b", sql, re.I | re.S)) and not re.search(r"\b(where|limit|join|count\s*\()", sql, re.I)


class Scan(ast.NodeVisitor):
    def __init__(self, file):
        self.file, self.unit, self.owner, self.loop, self.serial = file, None, [], 0, 0
        self.seen = set()

    def flag(self, label, node):
        if self.unit is not None and [label, node.lineno] not in self.unit["signals"]:
            self.unit["signals"].append([label, node.lineno])

    def visit_ClassDef(self, node):
        self.owner.append(node.name)
        self.generic_visit(node)
        self.owner.pop()

    def visit_FunctionDef(self, node):
        if self.unit is not None:
            loop, serial = self.loop, self.serial
            self.loop = self.serial = 0
            self.generic_visit(node)
            self.loop, self.serial = loop, serial
            return
        decorators = [dotted(d) for d in node.decorator_list]
        kind = "route" if any(ROUTE.search(d) for d in decorators) else "task" if any(TASK.search(d) for d in decorators) else "method" if self.owner else "function"
        self.unit = dict(name=".".join(self.owner + [node.name]), kind=kind, file=self.file, line=node.lineno, signals=[], data=0, http=0)
        units.append(self.unit)
        self.generic_visit(node)
        self.unit = None

    visit_AsyncFunctionDef = visit_FunctionDef

    def looped(self, node, first, serial):
        """The first iterable is read once, so visit it outside the loop."""
        for part in first:
            self.visit(part)
        self.loop += 1
        self.serial += serial
        for child in ast.iter_child_nodes(node):
            if child not in first:
                self.visit(child)
        self.loop -= 1
        self.serial -= serial

    def visit_For(self, node):
        if dotted(node.iter).endswith(".iterrows"):
            self.flag("Loops over a table row by row", node)
        self.looped(node, [node.iter], 1)

    visit_AsyncFor = visit_For

    def visit_While(self, node):
        self.looped(node, [], 1)

    def comp(self, node):
        self.looped(node, [node.generators[0].iter], 0)

    visit_ListComp = visit_SetComp = visit_DictComp = visit_GeneratorExp = comp

    def visit_Await(self, node):
        if self.serial and isinstance(node.value, ast.Call) and not self.touch(node.value):
            self.flag("Waits one by one", node)
        self.generic_visit(node)

    def touch(self, node):
        name = dotted(node)
        if HTTP.search(name):
            return "http"
        if ORM.search(name) or (SQL_CALL.search(name) and "." in name):
            return "data"
        return None

    def visit_Call(self, node):
        name = dotted(node)
        if isinstance(node.func, ast.Name):
            uses.append([node.func.id, self.file, node.lineno])
        if id(node) not in self.seen and self.unit is not None:
            inner = node.func
            while isinstance(inner, (ast.Attribute, ast.Call, ast.Subscript)):
                if isinstance(inner, ast.Call):
                    self.seen.add(id(inner))
                    inner = inner.func
                else:
                    inner = inner.value
            kind = self.touch(node)
            if kind:
                self.unit[kind] += 1
                if self.loop:
                    self.flag("Request inside a loop" if kind == "http" else "Query inside a loop", node)
                if name.endswith((".objects.all", ".query.all")) or whole(sql_text(node)):
                    self.flag("Reads a whole table", node)
            elif self.loop:
                if name == "re.compile" or name.endswith(".strptime"):
                    self.flag("Rebuilds a formatter in a loop", node)
                elif name in ("pd.concat", "pandas.concat", "np.append", "numpy.append", "np.concatenate"):
                    self.flag("Copies a growing list", node)
                elif name == "sorted" or name.endswith(".sort"):
                    self.flag("Sorts inside a loop", node)
                elif name in ("copy.deepcopy", "deepcopy"):
                    self.flag("Clones with JSON in a loop", node)
        self.generic_visit(node)


for file in json.load(sys.stdin):
    try:
        Scan(file).visit(ast.parse((root / file).read_text(encoding="utf-8")))
    except (SyntaxError, UnicodeDecodeError, OSError, RecursionError) as error:
        skipped.append([file, str(error).split("\n")[0]])
json.dump(dict(units=units, uses=uses, skipped=skipped), sys.stdout)
