"""Run one calculation with the user's installed Windows PoB2 LuaJIT runtime.

No Python packages are required. One fresh Lua state/process per build prevents
cross-build cache contamination. This does not drive or change the desktop UI.
"""
import ctypes
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import xml.etree.ElementTree as ET
sys.dont_write_bytecode = True
coverage_spec = importlib.util.spec_from_file_location('forge_patch_coverage', Path(__file__).with_name('patch_coverage.py'))
coverage_module = importlib.util.module_from_spec(coverage_spec)
coverage_spec.loader.exec_module(coverage_module)
inspect_coverage = coverage_module.inspect_coverage


def run():
    if sys.platform != 'win32' or ctypes.sizeof(ctypes.c_void_p) != 8:
        raise RuntimeError('Automatic calculation needs 64-bit Windows Python and PoB2.')
    pob = Path(sys.argv[1]).resolve(strict=True)
    if (pob / 'first.run').exists():
        raise RuntimeError('Finish installing PoB2 before connecting its calculator.')
    request = json.loads(sys.stdin.buffer.read(17000000))
    xml = request['xml']
    if not isinstance(xml, str) or '<!DOCTYPE' in xml.upper() or '<!ENTITY' in xml.upper():
        raise ValueError('Unsupported build XML.')
    root = ET.fromstring(xml)
    if root.tag != 'PathOfBuilding2' or root.find('Build') is None:
        raise ValueError('A complete PoB2 build is required.')
    skill = request.get('skillGroup')
    if skill is not None and (type(skill) is not int or not 1 <= skill <= 200):
        raise ValueError('Invalid skill group.')
    optimization = request.get('optimization')
    if optimization is not None:
        if not isinstance(optimization, dict) or optimization.get('slot') != 'weapon' or type(optimization.get('level')) is not int or optimization['level'] != int(root.find('Build').get('level', 0)) or type(optimization.get('keepDefences')) is not bool or skill is None:
            raise ValueError('Optimization must use the imported character level and a selected skill.')
    dll_directory = os.add_dll_directory(str(pob))
    lua = ctypes.CDLL(str(pob / 'lua51.dll'))
    signatures = {
        'luaL_newstate': ([], ctypes.c_void_p),
        'luaL_openlibs': ([ctypes.c_void_p], None),
        'luaL_loadbuffer': ([ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.c_char_p], ctypes.c_int),
        'lua_pcall': ([ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int], ctypes.c_int),
        'lua_pushlstring': ([ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t], None),
        'lua_setfield': ([ctypes.c_void_p, ctypes.c_int, ctypes.c_char_p], None),
        'lua_tolstring': ([ctypes.c_void_p, ctypes.c_int, ctypes.POINTER(ctypes.c_size_t)], ctypes.c_void_p),
        'lua_close': ([ctypes.c_void_p], None),
    }
    for name, (arguments, result) in signatures.items():
        fn = getattr(lua, name)
        fn.argtypes, fn.restype = arguments, result
    state = lua.luaL_newstate()
    if not state:
        raise RuntimeError('PoB2 runtime could not allocate a calculation state.')

    def global_string(name, value):
        encoded = value.encode('utf-8')
        lua.lua_pushlstring(state, encoded, len(encoded))
        lua.lua_setfield(state, -10002, name.encode('ascii'))

    try:
        lua.luaL_openlibs(state)
        with tempfile.TemporaryDirectory(prefix='forge-pob2-') as scratch:
            os.chdir(pob)
            global_string('_FORGE_POB', pob.as_posix())
            global_string('_FORGE_SCRATCH', Path(scratch).as_posix())
            global_string('_FORGE_HELPERS', Path(__file__).resolve().parent.as_posix())
            global_string('_FORGE_XML', xml)
            global_string('_FORGE_CLASS', root.find('Build').get('className', ''))
            global_string('_FORGE_ASCENDANCY', root.find('Build').get('ascendClassName', 'None'))
            global_string('_FORGE_SKILL', str(skill or ''))
            global_string('_FORGE_OPTIMIZE', json.dumps(optimization) if optimization else '')
            global_string('_FORGE_PATCH_COVERAGE', json.dumps(inspect_coverage(pob)))
            tree = root.find('Tree')
            specs = tree.findall('Spec') if tree is not None else []
            spec_index = int(tree.get('activeSpec', '1')) - 1 if tree is not None else 0
            spec = specs[spec_index] if 0 <= spec_index < len(specs) else None
            node_ids = [int(value) for value in spec.get('nodes', '').split(',') if value.strip()] if spec is not None else []
            jewel_slots = [{'nodeId': int(slot.get('nodeId', 0)), 'itemId': int(slot.get('itemId', 0))}
                           for slot in spec.findall('./Sockets/Socket')] if spec is not None else []
            global_string('_FORGE_VALIDATION_INPUT', json.dumps({'nodes': node_ids, 'jewels': jewel_slots, 'level': int(root.find('Build').get('level', 0))}))
            script = Path(__file__).with_name('calculate.lua').read_bytes()
            status = lua.luaL_loadbuffer(state, script, len(script), b'ForgeCalculator')
            if not status:
                status = lua.lua_pcall(state, 0, 1, 0)
            size = ctypes.c_size_t()
            pointer = lua.lua_tolstring(state, -1, ctypes.byref(size))
            result = ctypes.string_at(pointer, size.value).decode('utf-8', 'replace') if pointer else ''
            if status:
                raise RuntimeError(result[:1800] or 'PoB2 could not calculate this build.')
            output = json.loads(result)
            print(json.dumps(output, ensure_ascii=True, allow_nan=False))
    finally:
        lua.lua_close(state)
        dll_directory.close()


if __name__ == '__main__':
    try:
        run()
    except Exception as error:
        print(json.dumps({'error': str(error)[:1800]}, ensure_ascii=True))
        sys.exit(1)
