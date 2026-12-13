-- Read the same resolved gem instances used by native PoB2. Skill use frequency
-- is deliberately not inferred: an uncast utility skill can carry useful gems.
return function(build)
    local counts = {Red=0, Green=0, Blue=0}
    local groups, issues = {}, {}
    local colours = {[1]='Red', [2]='Green', [3]='Blue'}
    for index, group in ipairs(build.skillsTab.socketGroupList) do
        local row = {index=index, name=StripEscapes(group.label or group.displayLabel or 'Skill group'), enabled=group.enabled == true, activeWeaponSet=group.slotEnabled ~= false, supports={}}
        for _, gem in ipairs(group.gemList or {}) do
            local effect = gem.supportEffect
            local granted = effect and effect.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
            if granted and granted.support and not granted.hidden then
                local colour = colours[granted.color]
                -- Match CalcSetup's socketed-support counter, including its known
                -- weapon-set limitation. Do not silently substitute a new formula.
                local counted = group.enabled == true and effect ~= nil
                if counted and colour then counts[colour] = counts[colour] + 1 end
                -- A support that grants another skill can display that skill's
                -- effect instead. Applicability belongs to the support itself.
                local display = effect
                local status = 'not evaluated'
                if not group.enabled or gem.enabled == false then status = 'disabled'
                elseif group.slotEnabled == false then status = 'inactive weapon set'
                elseif display and display.superseded then status = 'superseded'
                elseif display and display.isSupporting and next(display.isSupporting) then status = 'applies'
                elseif #(group.displaySkillList or {}) > 0 then
                    status = 'not applied by PoB2'
                    table.insert(issues, row.name..': '..(gem.nameSpec or granted.name or 'Support')..' was not applied by PoB2 to any resolved active skill in this group; verify the link and engine support')
                end
                table.insert(row.supports, {name=gem.nameSpec or granted.name or 'Support', nativeName=granted.name, colour=colour or 'Other', counted=counted, status=status})
            end
        end
        if #row.supports > 0 then table.insert(groups, row) end
    end
    local most, maximum = {}, math.max(counts.Red, counts.Green, counts.Blue)
    if maximum > 0 then for _, colour in ipairs({'Red','Green','Blue'}) do if counts[colour] == maximum then table.insert(most, colour) end end end
    local allocated = {}
    for _, node in pairs(build.spec.allocNodes) do
        if node.name == 'Gem Studded' or node.name == 'Thaumaturgical Infusion' or node.name == 'Integrated Efficiency' then table.insert(allocated, node.name) end
    end
    table.sort(allocated)
    local nativeMost = {}
    local conditions = build.calcsTab.mainEnv.modDB.conditions
    for _, colour in ipairs({'Red','Green','Blue'}) do
        if conditions['MostNumerous'..colour..'SocketedSupports'] then table.insert(nativeMost, colour) end
    end
    if #most > 1 then for _, name in ipairs(allocated) do if name == 'Gem Studded' and #nativeMost ~= #most then
        table.insert(issues, 'Gem Studded has tied support colours, but this PoB2 version activates only one tied colour. Its cost/defence result does not model all bonuses described by the node')
    end end end
    return {counts=counts, mostNumerous=most, nativeMostNumerous=nativeMost, allocatedNodes=allocated, groups=groups, issues=issues,
        scope='Native PoB2 socketed-support counts, not a record of skills used in combat. Intentional uncast utility groups are retained. Integrated Efficiency is per connected skill. The installed engine notes a weapon-set counting limitation; verify colour bonuses after weapon swaps in game.'}
end
