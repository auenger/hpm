const playerCollections = {
 '魔杖': /(^|[/_])(wand|mozhang)|魔杖/,
 '宠物与神奇动物': /(?:^|[/_])(?:pet(?:s?[/_.]|$)|owl|maotouying|chongwu|shenqidongwu|yuechishou|xiuxiu|hushuluoguo|xuexiao|cangxiao|xuerongrong)|宠物|猫头鹰|月痴兽/,
 '服装': /image\/clothes\/|\/(clothes|cloth|cloakroom|robe|fashion)[/_.]|shizhuang|changpao|长袍|时装/,
 '发型与妆容': /image\/(?:face|makeup)\/|\/hair[/_.]|(?:^|[/_])(?:hair|face|makeup|meimao|chunse|faxing|liuhai|zhuangrong|yanzhuang|eyebrow|eyetype|lips|skincolor)|发型|妆容/,
 '配饰与扫帚': /\/(?:hat|caps|bag|brooch|broosh|earring|glasses|scarf|tail|wand_bg|saoba|broom)[/_.]|(?:^|[_/])(?:saoba|broom|weijin|yanjing|ershi|xiongzhen|maozi)|眼镜|耳饰|围巾|扫帚|胸针/
};
const configKind = n => /wand/.test(n)?'魔杖':/(^|_)(pet|owl|animal)(_|$)/.test(n)?'宠物与神奇动物':/face|hair|makeup|earring/.test(n)?'发型与妆容':/broom|hat|accessory/.test(n)?'配饰与扫帚':/dress|cloth|fashion|cloakroom/.test(n)?'服装':'其他配置';
