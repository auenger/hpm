export const nightSkyGroups=data=>data.groups.filter(g=>/^(hgwzhp_|huogewozi_dixing|huogewozi_tiankonghezi$|huogewozi_shuimian$|hgwz_shuimian_pc_01$|huogewozi_shu0[123]$|huogewozi_tree_(04|05|06|07|15)$)/.test(g.name)&&!g.name.includes('zhangpeng'));

export const terrainLight=group=>group.name.startsWith('huogewozi_dixing')?group.light:null;
