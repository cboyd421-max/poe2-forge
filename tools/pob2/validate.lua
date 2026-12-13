-- Inspect native inputs and warnings without changing the build.
return function(build)
    local issues, seen = {}, {}
    local function issue(text)
        text = StripEscapes(tostring(text))
        if not seen[text] then seen[text] = true; table.insert(issues, text) end
    end
    for _, warning in ipairs(build.controls.warnings.lines or {}) do issue(warning) end
    local output = build.calcsTab.mainOutput or {}
    if #build.skillsTab.socketGroupList == 0 then issue('The build has no configured skill groups') end
    for _, attr in ipairs({'Str','Dex','Int'}) do
        if (output['Req'..attr] or 0) > (output[attr] or 0) then issue('Unmet '..attr..' requirement') end
    end
    local equipment = {}
    for slotName, slot in pairs(build.itemsTab.activeItemSet) do
        if type(slot) == 'table' and slot.selItemId and slot.selItemId ~= 0 then
            local item = build.itemsTab.items[slot.selItemId]
            if item then
                table.insert(equipment, {slot=slotName, name=item.name or item.baseName or '', requiredLevel=item.requirements and item.requirements.level or 0})
                if item.requirements and (item.requirements.level or 0) > build.characterLevel then issue(slotName..' requires level '..item.requirements.level) end
                for _, lines in ipairs({item.explicitModLines or {}, item.implicitModLines or {}}) do
                    for _, line in ipairs(lines) do
                        if not line.modList then issue(slotName..' contains a modifier not modeled by PoB2: '..(line.line or '?')) end
                    end
                end
            else issue('Missing item in '..slotName) end
        end
    end
    -- Passive jewels are stored on the spec, outside activeItemSet.
    local jewels = {}
    for nodeId, itemId in pairs(build.spec.jewels or {}) do
        local node = build.spec.allocNodes[nodeId]
        if node and itemId ~= 0 then
            local item = build.itemsTab.items[itemId]
            local slotName = 'Jewel '..tostring(nodeId)
            if not item then
                issue('Missing item in '..slotName)
            else
                table.insert(jewels, {nodeId=nodeId, itemId=itemId, name=item.name or item.baseName or '', sinister=node.sinister == true})
                if not build.itemsTab:IsItemValidForSlot(item, slotName) then issue('Invalid jewel for '..slotName) end
                if item.requirements and (item.requirements.level or 0) > build.characterLevel then issue(slotName..' requires level '..item.requirements.level) end
                for _, lines in ipairs({item.explicitModLines or {}, item.implicitModLines or {}}) do
                    for _, line in ipairs(lines) do
                        if not line.modList then issue(slotName..' contains a modifier not modeled by PoB2: '..(line.line or '?')) end
                    end
                end
            end
        end
    end
    for _, group in ipairs(build.skillsTab.socketGroupList) do
        if group.enabled ~= false then
            for _, gem in ipairs(group.gemList or {}) do
                if gem.enabled ~= false then
                    if not gem.gemData and not (gem.skillId and data.skills[gem.skillId]) then issue('Unrecognized gem: '..(gem.nameSpec or '?')) end
                    if (gem.reqLevel or 0) > build.characterLevel then issue((gem.nameSpec or 'Gem')..' requires level '..gem.reqLevel) end
                end
            end
        end
    end
    local supportAudit = dofile(_FORGE_HELPERS .. '/support-audit.lua')(build)
    for _, text in ipairs(supportAudit.issues) do issue(text) end
    local coverage = require('dkjson').decode(_FORGE_PATCH_COVERAGE or '{}') or {}
    local coverageIssues = {}
    for _, row in ipairs(supportAudit.groups) do
        if row.enabled and row.activeWeaponSet then
            for _, support in ipairs(row.supports) do
                if support.status == 'applies' then
                    for _, warning in ipairs(coverage.warnings or {}) do
                        if (support.nativeName or support.name) == warning.name then
                            issue(warning.message)
                            table.insert(coverageIssues, warning)
                        end
                    end
                end
            end
        end
    end
    local normal, ascendancy, secondary, sockets, set1, set2, set3 = build.spec:CountAllocNodes()
    set3 = set3 or 0
    local sharedWeaponPoints = set1 + set2 + set3 - math.max(set1, set2, set3)
    -- This is an upper bound; actual earned quest/trial points are not inferred.
    local maxNormal = build.characterLevel - 1 + (build.maxWeaponSets or 0) + (output.ExtraPoints or 0)
    if normal - sharedWeaponPoints > maxNormal then issue('Too many passive points for this level, even with all quest bonuses') end
    if ascendancy > 8 or secondary > 8 then issue('Too many ascendancy points') end
    local requested = require('dkjson').decode(_FORGE_VALIDATION_INPUT or '{}') or {}
    for _, socket in ipairs(requested.jewels or {}) do
        local nodeId, itemId = tonumber(socket.nodeId), tonumber(socket.itemId)
        -- Stored jewels in unallocated sockets are not part of the current loadout.
        if itemId and itemId ~= 0 and build.spec.allocNodes[nodeId] and build.spec.jewels[nodeId] ~= itemId then
            issue('PoB2 did not retain requested jewel '..tostring(itemId)..' in socket '..tostring(nodeId))
        end
    end
    for _, id in ipairs(requested.nodes or {}) do
        if not build.spec.allocNodes[tonumber(id)] then issue('PoB2 did not retain requested passive node '..tostring(id)) end
        local node = build.spec.nodes[tonumber(id)]
        if node and node.unlockConstraint then
            local constraint = node.unlockConstraint
            if constraint.ascendancy and constraint.ascendancy ~= build.spec.curAscendClassName then
                issue((node.name or tostring(id))..' requires '..constraint.ascendancy..' ascendancy access')
            end
            for _, prerequisite in ipairs(constraint.nodes or {}) do
                if not build.spec.allocNodes[prerequisite] then issue((node.name or tostring(id))..' requires passive '..tostring(prerequisite)) end
            end
        end
    end
    for id, node in pairs(build.spec.allocNodes) do
        if node.type ~= 'ClassStart' and node.type ~= 'AscendClassStart' and not node.isFreeAllocate and node.connectedToStart == false and #(node.intuitiveLeapLikesAffecting or {}) == 0 then
            issue('Passive node is disconnected: '..tostring(node.name or id))
        end
    end
    if requested.level and requested.level ~= build.characterLevel then issue('PoB2 changed the requested character level') end
    return {valid=#issues==0, issues=issues, scope='Installed PoB2 input and reviewed patch-coverage checks. Actual quest/trial rewards, legal affix generation, market availability and gameplay sustain are not established.', equipment=equipment, jewels=jewels, passivePoints=normal, ascendancyPoints=ascendancy, supportAudit=supportAudit, patchCoverage={patch=coverage.patch, reviewedAt=coverage.reviewedAt, issues=coverageIssues}}
end
