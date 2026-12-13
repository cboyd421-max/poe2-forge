"""Opt-in validation contracts using PoB's Lua runtime and synthetic objects."""
import ctypes
import json
import os
from pathlib import Path

pob = Path(os.environ['FORGE_NATIVE_POB']).resolve()
helpers = Path(__file__).resolve().parents[1] / 'tools/pob2'
with os.add_dll_directory(str(pob)):
    lua = ctypes.CDLL(str(pob / 'lua51.dll'))
    for name, arguments, result in [
        ('luaL_newstate', [], ctypes.c_void_p),
        ('luaL_openlibs', [ctypes.c_void_p], None),
        ('luaL_loadbuffer', [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.c_char_p], ctypes.c_int),
        ('lua_pcall', [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int], ctypes.c_int),
        ('lua_tolstring', [ctypes.c_void_p, ctypes.c_int, ctypes.POINTER(ctypes.c_size_t)], ctypes.c_void_p),
        ('lua_close', [ctypes.c_void_p], None),
    ]:
        getattr(lua, name).argtypes, getattr(lua, name).restype = arguments, result
    script = f'''
package.path = {json.dumps((pob / 'lua/?.lua').as_posix())}
_FORGE_HELPERS = {json.dumps(helpers.as_posix())}
function StripEscapes(value) return tostring(value) end
local validate = dofile(_FORGE_HELPERS .. '/validate.lua')
local build = {{
    characterLevel=65, maxWeaponSets=24,
    controls={{warnings={{lines={{}}}}}},
    calcsTab={{mainOutput={{}},mainEnv={{modDB={{conditions={{}}}}}}}},
    skillsTab={{socketGroupList={{{{enabled=true,gemList={{}}}}}}}},
    itemsTab={{activeItemSet={{}}}}, spec={{allocNodes={{}},jewels={{}}}}
}}
build.spec.CountAllocNodes = function() return 110,0,0,0,12,12,12 end
assert(validate(build).valid, 'Third-set points must share the same passive budget')
build.spec.CountAllocNodes = function() return 113,0,0,0,12,12,12 end
assert(not validate(build).valid, 'Overspending with three sets must remain invalid')
build.spec.CountAllocNodes = function() return 100,0,0,0,12,12 end
assert(validate(build).valid, 'Legacy two-set count remains supported')
local optimize = dofile(_FORGE_HELPERS .. '/optimize.lua')
for _, set in ipairs({{2,3}}) do
    build.itemsTab.activeItemSet = {{weaponSet=set}}
    local ok, message = pcall(optimize, build, {{}}, {{}})
    assert(not ok and message:find('primary weapon set'), 'Nonprimary set must fail before item optimization')
end
return 'PASS: five native Lua budget and weapon-set controls'
'''.encode('utf-8')
    state = lua.luaL_newstate()
    try:
        lua.luaL_openlibs(state)
        status = lua.luaL_loadbuffer(state, script, len(script), b'ForgeNativeContracts')
        if not status:
            status = lua.lua_pcall(state, 0, 1, 0)
        size = ctypes.c_size_t()
        pointer = lua.lua_tolstring(state, -1, ctypes.byref(size))
        text = ctypes.string_at(pointer, size.value).decode('utf-8') if pointer else ''
        if status:
            raise RuntimeError(text)
        print(text)
    finally:
        lua.lua_close(state)
