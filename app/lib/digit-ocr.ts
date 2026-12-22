import { MYSTERY } from "./shikaku";

export interface DigitRecognitionResult {
  text: string;
  value: number | null;
  confidence: number;
}

interface DigitTemplate {
  digit: number;
  aspectRatio: number;
  boxVec: Float32Array;
  arVec: Float32Array;
}

const BOX_W = 16;
const BOX_H = 24;
const AR_SIZE = 24;

// Pre-baked 16x24 ink templates (0..f per pixel) across 5 sans/geometric weights & styles.
// Ensures consistent pure-JS recognition even when WebAssembly/canvas fonts vary or are restricted.
const BAKED_DIGIT_TEMPLATES: [number, number, string][] = [
  [0, 0.8, "000038defd9300000006dffffffd6100005effffffffe60002cffffffffffc3007ffffb55bffff802bfffd3002cfffc24efff910008fffe57ffff700006efff89fffe500004efffaafffe400003efffbbfffe400003dfffccfffe300002dfffdcfffe300002dfffdbfffe400003dfffcafffe400003efffb9fffe500004efffa7ffff700006efff84efff910008fffe52bfffd3002cfffc207ffffb55bffff8002cffffffffffc30005effffffffe6000006dffffffd6100000039defd940000"],
  [1, 0.711, "1469dfffffa00000cdffffffffa00000ffffffffffa00000ffffffffffa00000fedb9dffffa0000085312cffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000000001bffffa0000066667dffffc66665effffffffffffffceffffffffffffffceffffffffffffffceffffffffffffffc"],
  [2, 0.718, "1479cdefed951000befffffffffeb400dffffffffffffd30dfffffffffffffa1dfdb8657bfffffe5b83100002bfffff82000000004effffa0000000002dffffa0000000002dffff80000000006ffffe5000000002cffffa100000002affffe400000002affffe600000002affffe810000002affffe710000002affffe710000002affffe810000002affffe710000002affffe710000000afffffb555555554effffffffffffffceffffffffffffffceffffffffffffffceffffffffffffffc"],
  [3, 0.725, "0158bdefedb840001aefffffffffd8101bffffffffffff811bffffffffffffd41bc964458dfffff70310000004effff80000000002cffff80000000004dfffe5000022236cffff910003ddddefffea200003effffffe82000003efffffffea200003efffffffff91000133459dffffe70000000004dffffc00000000008ffffe00000000007fffff10000000008fffff8620000004cffffdbec964458dfffff9bfffffffffffffc3bffffffffffffe60aefffffffffeb400148bdefeec951000"],
  [4, 0.842, "00000008ffffe4000000003dffffe4000000008fffffe400000003dfffffe400000019ffffffe40000004dfecfffe4000001affb8fffe4000004efe57fffe400001affa17fffe400005efe407fffe40001bffa107fffe40006efd4007fffe4002bff91007fffe4007efd30007fffe400cff910007fffe400dffdccccdffffdcbdffffffffffffffedffffffffffffffedffffffffffffffe89999999cffffb98000000007fffe400000000007fffe400000000007fffe400000000007fffe400"],
  [5, 0.744, "4efffffffffffe404efffffffffffe404efffffffffffe404efffffffffffe404effe755555554104effe400000000004effe400000000004effe412211000004effebcdcb8510004efffffffffea3004efffffffffffc204effffffffffff914dc97557beffffd42521000029fffff70000000002cffffa0000000001affffb0000000001affffb6200000002cffffaeb51000029fffff7ffeb8657beffffd4ffffffffffffff81fffffffffffffa207beffffffffd82000158beffdb840000"],
  [6, 0.75, "0000038cefeda62000018dfffffffea10019ffffffffffc1007effffffffffc104dffffc74458cb119ffffa2000001303dfffd30000000006efff900000000009ffff52689852000bfffe8befffeb400cffffffffffffd50dfffffffffffffd4dfffffebabfffff9dffffe71018ffffdcffffc20002dffffbffffb10001cffff8ffffa10001cffff5efffc10002dffff2cfffe40005efffd18ffffc646dffff902cfffffffffffc3005efffffffffe600005dfffffffc500000038cefeb72000"],
  [7, 0.763, "bfffffffffffffffbfffffffffffffffbfffffffffffffffbffffffffffffffe5666666667dffffa0000000003dfffe50000000008ffffb1000000001cffff60000000005efffd2000000000affff90000000002dfffe40000000007ffffc1000000001bffff70000000004efffd30000000019ffff91000000003dfffe50000000007ffffb1000000001bffff70000000005efffd30000000009ffff91000000002dfffe40000000007ffffb1000000001bffff70000000003efffe30000000"],
  [8, 0.75, "00038ceffec84000017dffffffffe81017efffffffffff813cffffffffffffd36efffe9448effff77ffffa10019ffff87ffff700006ffff85efff910008fffe62bfffe7336efffb204dfffeddefffd50003affffffffb300004affffffffb41005dffffffffffd503dfffe8448efffd49ffff700006ffffacfffe300003dfffddfffd200002dfffedfffe300003dfffecffff700006ffffd9ffffe8448effffa4dffffffffffffe518ffffffffffff91017dffffffffd81000038beffec84000"],
  [9, 0.75, "00027befec830000005cfffffffd500005efffffffffe6003cfffffffffffc308ffffd746cffff81dfffe50003dfffd3ffffd20001bfffe6ffffc100009ffff9ffffc10001affffbffffd30001cffffddffff82016effffe9fffffcabefffffe4dfffffffffffffe05dffffffffffffd004befffec8efffc00025898625ffffa00000000008fffe70000000003dfffd3031000002affffa11ac85447cffffd401bfffffffffff7001bffffffffffa1001aefffffffd81000026adefec8300000"],
  [0, 0.675, "000039deed9300000016dffffffd6100006efea77aefe70002dfe710017efd2007ffa1000019ff801cfe40000004efc14efc20000002cfe46ffa100000009ff78ff8000000008ff9afe7000000006efabfe6000000006efbbfe6000000005efcbfe6000000005efcbfe6000000006efbafe7000000006efa8ff8000000008ff96ffa100000009ff74efc20000002cfe41cfe40000004efc107ffa1000019ff8002dfe710017efd20006efea77aefe7000016dffffffd6100000039dffd930000"],
  [1, 0.579, "1357adfffe300000cdeffffffe300000fffecacffe3000009753218ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe3000000000018ffe300000688888cfff988888afffffffffffffffafffffffffffffff"],
  [2, 0.615, "0137adefec9510006bdffffffffea300effec9878beffc40ed942100127dffb2830000000006eff6100000000002cffa000000000001affb000000000001affb000000000002dff9000000000008efe500000000004dff910000000003cffc30000000003bffd50000000003affd60000000003bffd50000000003bffd50000000003bffd50000000003cffd50000000004cffc40000000004cffc40000000005cffc40000000000dfffa77777777776fffffffffffffffefffffffffffffffe"],
  [3, 0.625, "0358bdefec9510004deffffffffea3005eeda8667aeffc405b731000016dffa1110000000006efd4000000000002dff6000000000001cff6000000000003dfe4000000000018ffb100000000138efd4000019ccccefea3000001bffffffc51000001799abdffe92000000000126dffa1000000000004dff70000000000009ffb0000000000006ffe0000000000006ffd0000000000008ffc200000000003dff8c7310000115cffc2feda86668beffd50defffffffffea300258bdefedb841000"],
  [4, 0.737, "000000002dffd200000000018fffd20000000004dfffd2000000001afcdfd2000000006ed5cfd200000002cf92cfd200000018fc31cfd20000003df701cfd2000001afb201cfd2000006ee5001cfd200002cfa1001cfd200008fd40001cfd20003df910001cfd20019fc300001cfd2005ee7000001cfd200afd5333335dfd533bfffffffffffffffbfffffffffffffff3555555556dfe6550000000001cfd2000000000001cfd2000000000001cfd2000000000001cfd2000000000001cfd200"],
  [5, 0.641, "2cfffffffffffc202cfffffffffffc202cfe8777777775102cfd2000000000002cfd2000000000002cfd2000000000002cfd2000000000002cfd3122110000002cfeacddca6200002cfffffffffd71002ceb9778adffe9102631100014affe7000000000002affc3000000000004dff6000000000000bff90000000000009ffa0000000000009ffa000000000000bff9000000000004dff620000000002affd3d831100014affe70ffeb9778adffe910cefffffffffd7100258bdefeda620000"],
  [6, 0.65, "0000149cefec841000029efffffffd50003bffd9767ade6001affb410001495007ffa200000001102dfd3000000000006ffa100000000000afe6002333200000efe439defec93000ffd6cfffffffc500ffeefd8447cffe50ffffb300002affc2fffe50000003dfe6fffc10000000aff9fff9000000007efcfff8000000006efddff8000000006efd9ffa000000007ffb6efc20000000aff92cfe60000004efe406efd510014cff91019ffe9669dffc300018effffffea300000049dfeda61000"],
  [7, 0.658, "dffffffffffffffcdffffffffffffffa78888888888affe6000000000008ffc200000000002cff8000000000005efe400000000000affa100000000003dff6000000000007ffd200000000002bff9000000000005efe400000000000affb100000000003dff7000000000006ffd300000000001bff9100000000004efe5000000000009ffc200000000002cff8000000000006ffd300000000001affa100000000003dfe5000000000008ffc200000000002cff8000000000004ffe400000000"],
  [8, 0.675, "00026bdeedb62000004befffffffb40003dffc8668cffd3009ffc310013cff902cfe50000004efd23dfc20000002cfe43dfc20000001bfe42cfd30000002dfd208ff80000007ff9003cfd620026dfd30003aeedccdeea3000014bffffffc5100018dfebaabefd81008ffc410014bff804efd30000003dfe47ff9100000009ff8aff7000000006efaafe7000000006efa9ff8000000008ff96efc30000002cff62cffa310012affc206effc8668cffe60006cffffffffc61000027bdffdb73000"],
  [9, 0.65, "00015adefd950000003aeffffffe820003cffd9669dffa1009ffc410015dfe604dfe50000005efc28ffb10000001cfe6aff8000000009ff9cfe6000000008ffdcfe6000000008fffbff7000000009fff9ffa00000001bfff5efd40000004efff1bffa200003bffff04dffc7447cfeeff005cfffffffd7dff00039ceffd943efe0000023332006efb000000000000aff6000000000003dfd301100000002aff700594100013affa1005eda7679dffb30004dfffffffe920000048cefed9410000"],
  [0, 0.667, "00015adffdb610000018effffffea300018efffffffffb2004efffebbeffff6009fffd5114dfffb12cfff910007effe44effe500003dfff76fffd200001bfffa8fffc100001afffb9fffc1000019fffdafffb1000008fffeafffb1000008fffeafffb1000008fffeafffb1000018fffd9fffc1000019fffc8fffd200001bfffb6fffd400002cfff94dffe700004efff61cfffc20019fffd308ffffb659efffb103dffffffffffe50007efffffffffa100017effffffe9200000049dffda61000"],
  [1, 0.459, "00000000005dfffa0000000014bffffa000000137cfffffa133568bdfffffffa7eeefffffffffffa8ffffffffffffffa7ffffffffffffffa133333337dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa000000005dfffffa"],
  [2, 0.658, "00037befeda61000015cfffffffeb40005dffffffffffc402cffffdcceffffb27ffff93014cffff6bfffc300005efffadfff9100002cfffcefff8000001bfffd33332000002cfffc00000000004efff90000000001afffe40000000029ffff8100000003aefffb200000015cfffea200000028efffe820000003bffffc510000004cfffe9200000003cfffe8100000002bfffe71000000006efffe7666666665bffffffffffffffceffffffffffffffcfffffffffffffffcfffffffffffffffc"],
  [3, 0.667, "00027bdeeda61000004bfffffffeb30004dffffffffffc3009ffffcbbeffff803dfff92014cfffc25effd300008fffd36fffc100006effd425554000007fffc20000000002bfff90000000246cfffb200000009fffffa200000000afffffc6100000008ddefffe810000001237dfffe400000000005dfff900000000001afffc455540000019fffd9fffb100001bfffc7fffe610016efffa4efffd8559efffe61affffffffffffb103cffffffffffd40004beffffffeb40000016adeeda61000"],
  [4, 0.703, "00000002bffffa1000000007effffa100000002cfffffa100000008ffffffa10000003dfeefffa10000019ffacfffa1000004efd4bfffa100001aff81bfffa100005efc20bfffa10002bff700bfffa10007efb200bfffa1002cfe5000bfffa1008ff91000bfffa103dfe40000bfffa10affa32222cfffb32dfffeeeeefffffeedfffffffffffffffdfffffffffffffffaccccccccefffecc000000000bfffa10000000000bfffa10000000000bfffa10000000000bfffa10000000000bfffa10"],
  [5, 0.684, "004effffffffffd3006effffffffffd3008fffffffffffd3019fffffffffffd301bffb666666665102dff8000000000003efe6000000000005ffe4146542000007ffe8ceffec610009ffffffffffe9100bfffffffffffe702cfffc866aefffd328aa9410029efff800000000002cfffb000000000019fffd000000000008fffe000000000019fffd35553000002cfffbafffc310029ffff77ffffc867befffd33cffffffffffff8006efffffffffea10016cfffffffe820000037befec940000"],
  [6, 0.641, "000048cefec830000018dfffffffd610018efffffffffe6005efffebbcefffc22bfffc41017efff65effe600001788849fffc20000000000cfff910122110000efff826acdb83000ffffabffffffd710fffffffffffffe70ffffffdbbdffffd3fffffa31029ffff8ffffc300003cfffcffff80000008fffeffff60000007fffeefff70000008fffebfffa100002bfffc7fffe610017efff83dfffe9569efffe408ffffffffffff9102bffffffffffb20002aeffffffea20000015adeeda51000"],
  [7, 0.73, "bffffffffffffffabffffffffffffffabffffffffffffffabffffffffffffffa68888888889effe600000000017fff810000000005effc20000000002bffe500000000008fff810000000003dffd300000000019fff700000000004dffd200000000019fff800000000003dffd300000000007effa10000000001bffe600000000003dffd300000000005fffb100000000008fff800000000000bfff600000000002cffe400000000003dffd300000000005effd200000000006fffc10000000"],
  [8, 0.667, "000159defda610000029effffffea30002affffffffffc3007ffffdbbcffffa11cfffa31028effd43dffd300001afff64dffb1000007fff63dffc2000018ffe51bffe600003cffd304dffe8436cffe60004cffffffffd610004bffffffffd51005dfffeddefffe813dfffc5224aeffe69fffd400002bfffccfff91000006ffffdfff81000005ffffdfffa1000007ffffafffe610004cfffe6efffe9558dffffa1bffffffffffffd304dffffffffffe60003aefffffffc51000016adefdb72000"],
  [9, 0.667, "00015adeed9400000029effffffd610002afffffffffe71008ffffdbbefffd403dfffa3014cfffa06fffd300005effd39fffa100001cfff6afff8000001afff9bfff8000001afffb9fffa100001cfffc7fffd300005efffd4efffa3014cffffd1affffdbbefffffd03dffffffffefffc004cffffffaafffb00027bcdb62afff900000122101cfff700000000004effe43888720002bfffc15efffb656bffff802cfffffffffffc2005efffffffffd500006cfffffffc500000028befec720000"],
  [0, 0.649, "000039cefdb610000016dffffffea300006effdaabeffa2003dff931026dfe8009ffb2000007efc32cfe50000002bff65efc200000007ffa7ff9100000005efdaff7000000003dffbff6000000002cffcff5000000002cffdff5000000002cffdff5000000002cffcff5000000002cffbff6000000003dffaff7000000003dff7ff9100000005efd5efc200000007ffa2cfe50000002bff608ffb2000007efc203dff931026dfe70006effdaabeff9100017dffffffea200000049cefda51000"],
  [1, 0.361, "000000000003bfff00000000001aefff00000000028effff000111247bffffff4678abdeefffffffbeffffffffffffff79aaaaaaabdfffff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff00000000028effff"],
  [2, 0.694, "00026adeeda62000003beffffffeb40003bffecaaceffc4009ffd620026cffb13dfe60000004dfe55efb100000009ff88ff8000000005ffa8dd5000000005ffb1221000000007ff9000000000002cfe6000000000018efc200000000029efd50000000016cffe6100000015beffc5000000028effe9300000005cffea4100000005dffb51000000005dfe820000000002bfe7100000000006efa100000000000aff6000000000000dffbaaaaaaaaaaa6fffffffffffffff9fffffffffffffff9"],
  [3, 0.649, "00037bdfedb73000016dffffffffc51005dffdb99beffd502cffa310014bffb25efd30000004dfe58ff810000001aff7aff6000000019ff7233100000002bff6000000000017efc20000003568befd500000019fffffb4000000019fffffd72000000035569dffa2000000000015dff80000000000006ffe0000000000003dff3320000000002cffffc2000000003dffefe4000000005efeaff910000002affa5efe8310013aefd418effda99bdffe60018dffffffffc61000048cefedb72000"],
  [4, 0.722, "0000000002bf91000000000007ff9100000000004dff910000000002bfff910000000018efff91000000005efaff9100000002bfb5ff9100000019fd43ff910000006ee713ff91000003cfa103ff91000019fd3003ff9100007ee60003ff910003df910003ff91001afc300003ff91007ee6000003ff9100bfebaaaaabffdaaabfffffffffffffffaddddddddeffeddd1222222224ffa2220000000003ff91000000000003ff91000000000003ff91000000000003ff91000000000003ff9100"],
  [5, 0.676, "019fffffffffff9001bfffffffffff9002dfd9999999995003ef81000000000005ef70000000000007fe50000000000009fe4000000000000afd2133332000001cfd7adefec830002cffefffffffc4004dffea7679dffd405efd5100015cffa1255300000004dfe50000000000009ff80000000000006ffb0000000000004ffc0000000000004ffb7761000000006ff9efe400000000aff69ffa10000005efc24dfe9310026dfe7007effda9acefe810017dfffffffd810000038cefec840000"],
  [6, 0.676, "000027befeb720000004bfffffffb300003cffda9aeffb2002bfe931014cff8007efa2000004efc21bfe400000009cb34dfb0000000000006ff80000000000009ff5025788520000bff45befffec7100cff9efeeeeffe920dffefb63349efe70dfff92000017efd3dffc20000001bff7cff8000000006ffaaff6000000004ffb8ff5000000004ffb6ff7000000005ffa3dfb100000009ff71afe71000005efd305efd720015cff80018effcaabeffa200018effffffe9200000159dfeda51000"],
  [7, 0.694, "bfffffffffffffffbfffffffffffffff8aaaaaaaaaaabffc0000000000008fd5000000000004de8000000000002bfa2000000000007fe4000000000003df80000000000019fd3000000000005ee7000000000001bfc2000000000006ef6000000000002bfc2000000000006ef8000000000001afd3000000000004efa1000000000008ff5000000000001cfd2000000000004efa1000000000008fe7000000000001bfe4000000000003efc2000000000005ffa1000000000008ff8100000000"],
  [8, 0.676, "00026adeed951000003beffffffe920003bffeb9abeff91009ffc410026dfe602cfe40000017ffa04efc10000003dfc24efc00000003dfc23dfd30000005efb119ff9200003cfe7003bfeb7557cfe920002afffffffe7100004bffffffff920006dfeb7568cffb304dfe7200013affb2aff810000002bfe6efe4000000006ffaffd2000000004ffcffd2000000004ffbdff4000000008ff98ffb20000003dfe53dffa310015cffb105dffda9abeffc30015cfffffffea30000027bdeeda61000"],
  [9, 0.676, "00026adfec840000003beffffffd710003cffeb9adffe5001affb410129efc305efc30000019ff80aff700000003dfc2dfe300000000afe4ffd2000000009ff6ffd2000000009ff8dff400000000bff9aff800000004effa6efd4000003bfffa1affd84237cfeffa03bfffeeeefcaff90028deffed937ff80001368874108ff6000000000000bfe4000000000002dfc25cc700000006ef904efc2000003cfe401bffa31014bff91004dffda9bdffb200005cffffffea300000038cefdb610000"],
  [0, 0.625, "0000369aa97300000028dffffffd920003bffffffffffc4019ffffdbbcffffa14effe821127effe58fff91000008fff9affe60000004effbaffe50000004dffcaffe50000003dffcaffe50000003dffcaffe505ab613dffcaffe52dffe33dffcaffe52dffe33dffcaffe505aa613dffcaffe50000003dffcaffe50000003dffcaffe50000004dffcaffe60000004effb8fff91000008fff94effe821127effe519ffffdbbcffffa103bffffffffffc400028dffffffd92000000369aa9730000"],
  [1, 0.658, "00003bffffa000000015dfffffa00000017effffffa000003aefffffffa00000bffffcbfffa00000cffea37effa00000cfd6107effa00000cb40007effa000005200007effa000000000007effa000000000007effa000000000007effa000000000007effa000000000007effa000000000007effa000000000007effa000000000007effa000000000007effa000000000007effa000000000007effa00000799999cfffd99997cffffffffffffffccffffffffffffffccffffffffffffffc"],
  [2, 0.641, "0000369aa96300000028dffffffd820002affffffffffb2019ffffdcceffff915efff93113bfffe48fffb200003dfff8bfff70000019fffa677730000019fffa00000000001afff900000000003dfff60000000001afffc20000000017effe70000000017efffa2000000017efffc3000000017efffc3000000017efffb3000000017efffc3000000017efffb3000000017efffb2000000017efffa3000000006efffe98888888887ffffffffffffffe7fffffffffffffff7fffffffffffffff"],
  [3, 0.641, "3dffffffffffffc23dffffffffffffc23dffffffffffffc22788888889efffa10000000029ffe92000000002aeff91000000003affe81000000003cffe71000000002bfffc51000000004effffec710000004effffffea2000003bcccefffe800000011124afffd400000000003cfff7000000000019fff9000000000008fffa222210000008fffacddc50000019fff9cfff9100002cfff78fffe72113afffe43cffffdbcdffff9105dffffffffffb30004aeffffffd82000001479aa9630000"],
  [4, 0.632, "000000003cfffb20000000019fffd40000000006effe80000000003cfffb2000000002afffd30000000007effe70000000004dfffa1000000002bfffd30000000018fffe60000000005efff91001111103cfffc30019ccc819fffe50001bfffa6efff810001bfffadfffb200001bfffaeffe6000001bfffaeffe7333334cfffaeffffffffffffffaeffffffffffffffaeeeeeeeeeeeffffa66666666667dfffa00000000001bfffa00000000001bfffa00000000001bfffa00000000001bfffa"],
  [5, 0.641, "3dffffffffffffb13dffffffffffffb13dffffffffffffb13dffe988888888603dffc200000000003dffc200000000003dffc200000000003dffc200000000003dffd755553100003dfffffffedc71003dfffffffffffa203bddddddefffff911333333335bfffe400000000003cfff8000000000008fffa000000000007fffb222210000007fffbaddc50000007fffaafffa100002bfff87fffe821139effe52bffffdccdffffa104cffffffffffc30003aeffffffd92000001479aa9630000"],
  [6, 0.667, "0000004effe60000000001afffa20000000005effe40000000001afffa10000000006effd30000000002cfff900000000007fffc30000000003dffe600000000008fffc10000000003dffe87aba6200009fffedfffffc5003dfffffffffffd407ffffc7569efffb1bfffa300016effe5effe40000019fff8fffc10000005fff9fffb10000005fffafffd20000007fff9cfff6100002cfff67fffd62114afffd22bffffdbcefffe7004cfffffffffe9100039dfffffec61000000479aa8520000"],
  [7, 0.684, "bfffffffffffffffbfffffffffffffffbfffffffffffffffbfffb999999bffffbfff40000019fffabfff4000003dffe5bfff4000008fffc16888200002cfff700000000005effd30000000001afff910000000003dffe400000000018fffa10000000002cfff600000000007effc20000000001bfff800000000004effd400000000009fff910000000003dffe500000000007fffc10000000002cfff700000000006effd30000000001bfff900000000004effe500000000008fffb10000000"],
  [8, 0.65, "0000479aa85200000039efffffec610003cfffffffffe8101affffcbbefffe404effe72114bfffa07fff9100004dffc27fff6000001dffd26fff7000002dffc13dffc300018eff8008fffb6458effc30017cfffeeffea3000039effffffc510004ceffffffffd8103cffeb6448dfff80afff8100004dffe4effd30000007fff7fffb10000005fff9fffc10000005fff9effe40000019fff8afffc521139effe43dfffecbbdffff8006effffffffffb20004aefffffed7200000147aaa9620000"],
  [9, 0.641, "0000369aa97300000029dffffffd930003bffffffffffc402bffffdccdffffb27fffe831127efff8cfff91000018fffdfffd40000002dffffffd20000000cffffffd20000001cffffffe50000003dfffcfffb200002afffd6efffb5335aefff91afffffeefffffd403afffffffffffa10027ceffeefffd40000024556dfff810000000008fffd30000000004dfff70000000001afffb20000000006effe60000000003dfffa10000000008fffe40000000004dfff91000000001afffd3000000"],
  [-1, 0.632, "1369bdefedb730007dffffffffffd820affffffffffffe91afffffffffffffe5afeca777befffffa9b6210002afffffc2100000006effffc0000000008effffa000000004dffffe600000005dfffffa10000016dfffffb30000017effffea20000005effffe920000001bfffff9100000002dffffe3000000002acccca1000000000000000000000000000000000000000029aaaa91000000003effffd2000000003effffd2000000003effffd2000000003effffd2000000003effffd200000"],
  [-1, 0.513, "257aceefedb83000deffffffffffd820ffeda8778befffb2d9521000126dfff8200000000007effd000000000004effe000000000007effc00000000004dffe60000000015cffe91000000018effd71000000029effc50000000029effb40000000018fffa20000000002bffd300000000003effc00000000003effb00000000003effb00000000003bcc900000000000000000000000000000000000000000003aaa8000000000004fffc100000000004fffc100000000004fffc1000000"],
  [-1, 0.667, "00026bdfeda51000005bfffffffea30004dffffffffffc301bffffffffffffa15efffe9559efffe68fffe710017efffaafffb100001bfffdaddd70000019fffe122210000019fffd00000000003dfffb0000000003bfffe6000000003bffffa100000005cfffe9200000002cfffd71000000007fffc50000000001cffe500000000002dffd20000000000156651000000000001111100000000004cddd600000000005efff700000000005efff700000000005efff700000000005efff700000"],
  [-1, 0.59, "00038cefedb72000017dffffffffc51018efeb877adffe604dfe7200014bffc39ff910000003dff6cfe600000001aff9efd400000001aff9555100000002cff7000000000006ffe400000000005dff810000000016dffa20000000017dfea20000000018efe710000000005efe710000000001bffa100000000003dfe5000000000003dfe4000000000003abb3000000000000000000000000000000000000000000012221000000000003ced3000000000003dfe3000000000003dfe3000000"],
  [-1, 0.526, "fffffffeca730000fffffffffffd8200fffffffffffffb309999999aceffffb30000000027dffff800000000018ffffc00000000005efffe00000000006efffe0000000002affffc000111125bfffff7002acccdefffffb2003dffffffffeb30003dfffffffd8200002cfffd97520000002cfff910000000002ceee9100000000014555300000000000000000000000000000000000000000014665300000000018efffd5000000004cfffffa000000003bfffff90000000004befea20000000"],
];

function resizeBilinear(
  src: Float32Array,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): Float32Array {
  const dst = new Float32Array(dw * dh);
  if (sw <= 0 || sh <= 0) return dst;
  for (let y = 0; y < dh; y++) {
    const sy = sh === 1 ? 0 : ((y + 0.5) * sh) / dh - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(sy)));
    const y1 = Math.max(0, Math.min(sh - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, sy - y0));
    for (let x = 0; x < dw; x++) {
      const sx = sw === 1 ? 0 : ((x + 0.5) * sw) / dw - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(sx)));
      const x1 = Math.max(0, Math.min(sw - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, sx - x0));

      const v00 = src[y0 * sw + x0];
      const v10 = src[y0 * sw + x1];
      const v01 = src[y1 * sw + x0];
      const v11 = src[y1 * sw + x1];
      const top = v00 + (v10 - v00) * fx;
      const bot = v01 + (v11 - v01) * fx;
      dst[y * dw + x] = top + (bot - top) * fy;
    }
  }
  return dst;
}

function blur3x3(src: Float32Array, w: number, h: number): Float32Array {
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(w - 1, x + 1);
      dst[y * w + x] =
        (src[ym * w + xm] +
          2 * src[ym * w + x] +
          src[ym * w + xp] +
          2 * src[y * w + xm] +
          4 * src[y * w + x] +
          2 * src[y * w + xp] +
          src[yp * w + xm] +
          2 * src[yp * w + x] +
          src[yp * w + xp]) /
        16;
    }
  }
  return dst;
}

function normalizeVector(arr: Float32Array): Float32Array {
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  const mean = sum / arr.length;
  let sq = 0;
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - mean;
    out[i] = d;
    sq += d * d;
  }
  const norm = Math.sqrt(sq);
  if (norm > 1e-6) {
    for (let i = 0; i < out.length; i++) out[i] /= norm;
  }
  return out;
}

function dotProduct(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function buildFeatures(
  ink: Float32Array,
  w: number,
  h: number,
  aspectRatio: number
): { boxVec: Float32Array; arVec: Float32Array } {
  const boxResized = resizeBilinear(ink, w, h, BOX_W, BOX_H);
  const boxVec = normalizeVector(blur3x3(boxResized, BOX_W, BOX_H));

  // Aspect-ratio-preserving 24x24 centered grid
  const arCanvas = new Float32Array(AR_SIZE * AR_SIZE);
  const virtualH = 20;
  const virtualW = Math.max(1, Math.round(virtualH * aspectRatio));
  const scale = 20 / Math.max(virtualH, virtualW);
  const nw = Math.max(1, Math.round(virtualW * scale));
  const nh = Math.max(1, Math.round(virtualH * scale));
  const fitted = resizeBilinear(ink, w, h, nw, nh);
  const ox = Math.floor((AR_SIZE - nw) / 2);
  const oy = Math.floor((AR_SIZE - nh) / 2);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      arCanvas[(oy + y) * AR_SIZE + (ox + x)] = fitted[y * nw + x];
    }
  }
  const arVec = normalizeVector(blur3x3(arCanvas, AR_SIZE, AR_SIZE));
  return { boxVec, arVec };
}

function renderBrowserCanvasTemplates(): DigitTemplate[] {
  if (typeof document === "undefined") return [];
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const fontSpecs = [
    "700 48px system-ui, -apple-system, Roboto, sans-serif",
    "600 48px sans-serif",
    "700 48px Arial, Helvetica, sans-serif",
    "700 48px ui-rounded, sans-serif",
  ];

  const symbols = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, -1];
  const out: DigitTemplate[] = [];
  for (const font of fontSpecs) {
    for (const digit of symbols) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 96, 96);
      ctx.fillStyle = "#000000";
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(digit === -1 ? "?" : String(digit), 48, 48);

      const img = ctx.getImageData(0, 0, 96, 96);
      let minX = 96;
      let maxX = -1;
      let minY = 96;
      let maxY = -1;
      for (let y = 0; y < 96; y++) {
        for (let x = 0; x < 96; x++) {
          const v = img.data[(y * 96 + x) * 4];
          if (v < 150) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) continue;
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      const ink = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const v = img.data[((minY + y) * 96 + (minX + x)) * 4];
          ink[y * cw + x] = (255 - v) / 255;
        }
      }
      const aspectRatio = cw / Math.max(1, ch);
      const { boxVec, arVec } = buildFeatures(ink, cw, ch, aspectRatio);
      out.push({ digit, aspectRatio, boxVec, arVec });
    }
  }
  return out;
}

let cachedTemplates: DigitTemplate[] | null = null;

function getTemplates(): DigitTemplate[] {
  if (cachedTemplates) return cachedTemplates;
  const templates: DigitTemplate[] = BAKED_DIGIT_TEMPLATES.map(
    ([digit, aspectRatio, hex]) => {
      const ink = new Float32Array(BOX_W * BOX_H);
      for (let i = 0; i < ink.length; i++) {
        const nibble = Number.parseInt(hex[i] || "0", 16);
        ink[i] = nibble / 15;
      }
      const { boxVec, arVec } = buildFeatures(ink, BOX_W, BOX_H, aspectRatio);
      return { digit, aspectRatio, boxVec, arVec };
    }
  );
  templates.push(...renderBrowserCanvasTemplates());
  cachedTemplates = templates;
  return templates;
}

export function normalizeCellPatch(
  imageData: ImageData,
  box: { x0: number; y0: number; x1: number; y1: number }
): { norm: Uint8ClampedArray; w: number; h: number } {
  const w = Math.max(4, box.x1 - box.x0);
  const h = Math.max(4, box.y1 - box.y0);
  const grays = new Uint8ClampedArray(w * h);
  const sorted: number[] = [];

  for (let y = 0; y < h; y++) {
    const srcY = Math.min(imageData.height - 1, Math.max(0, box.y0 + y));
    for (let x = 0; x < w; x++) {
      const srcX = Math.min(imageData.width - 1, Math.max(0, box.x0 + x));
      const p = (srcY * imageData.width + srcX) * 4;
      const g = Math.round(
        0.299 * imageData.data[p] +
          0.587 * imageData.data[p + 1] +
          0.114 * imageData.data[p + 2]
      );
      const idx = y * w + x;
      grays[idx] = g;
      sorted.push(g);
    }
  }

  sorted.sort((a, b) => a - b);
  const bgL = sorted[Math.floor(sorted.length / 2)];
  // Use 1st and 99th percentiles so isolated outlier pixels do not wash out contrast
  const lowL = sorted[Math.floor(sorted.length * 0.01)];
  const highL = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
  const lightOnDark = Math.abs(highL - bgL) > Math.abs(lowL - bgL);

  const norm = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    const g = grays[i];
    norm[i] = lightOnDark
      ? Math.max(
          0,
          Math.min(
            255,
            Math.round(255 - ((g - bgL) * 255) / Math.max(1, highL - bgL))
          )
        )
      : Math.max(
          0,
          Math.min(
            255,
            Math.round(((g - lowL) * 255) / Math.max(1, bgL - lowL))
          )
        );
  }

  return { norm, w, h };
}

interface CropBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function filterNoiseComponents(
  norm: Uint8ClampedArray,
  w: number,
  h: number
): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(w * h);
  const labels = new Int32Array(w * h);
  const comps: { area: number; height: number; pixels: number[] }[] = [];
  const queue = new Int32Array(w * h);

  for (let i = 0; i < w * h; i++) {
    if (norm[i] >= 150 || labels[i] !== 0) continue;
    const label = comps.length + 1;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = label;
    const pixels: number[] = [];
    let minY = h;
    let maxY = -1;

    while (head < tail) {
      const cur = queue[head++];
      pixels.push(cur);
      const cy = Math.floor(cur / w);
      const cx = cur - cy * w;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= w) continue;
          const ni = ny * w + nx;
          if (labels[ni] === 0 && norm[ni] < 150) {
            labels[ni] = label;
            queue[tail++] = ni;
          }
        }
      }
    }

    comps.push({
      area: pixels.length,
      height: maxY - minY + 1,
      pixels,
    });
  }

  if (comps.length === 0) return mask;
  let maxArea = 0;
  let maxHeight = 0;
  for (const c of comps) {
    if (c.area > maxArea) maxArea = c.area;
    if (c.height > maxHeight) maxHeight = c.height;
  }

  for (const c of comps) {
    const keep =
      c.area >= Math.max(3, maxArea * 0.04) ||
      c.height >= maxHeight * 0.55;
    if (keep) {
      for (const idx of c.pixels) mask[idx] = 1;
    }
  }
  return mask;
}

function splitDigitCrops(
  norm: Uint8ClampedArray,
  w: number,
  h: number
): CropBox[] {
  const mask = filterNoiseComponents(norm, w, h);
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return [];

  const cropH = maxY - minY + 1;
  const colInk = new Int32Array(maxX - minX + 1);
  for (let x = minX; x <= maxX; x++) {
    let count = 0;
    for (let y = minY; y <= maxY; y++) {
      if (mask[y * w + x]) count++;
    }
    colInk[x - minX] = count;
  }

  const spans: [number, number][] = [];
  let inSpan = false;
  let spanStart = minX;
  for (let x = minX; x <= maxX; x++) {
    const hasInk = colInk[x - minX] > 0;
    if (hasInk && !inSpan) {
      inSpan = true;
      spanStart = x;
    } else if (!hasInk && inSpan) {
      inSpan = false;
      spans.push([spanStart, x - 1]);
    }
  }
  if (inSpan) spans.push([spanStart, maxX]);

  // Split wide touching multi-digit spans recursively
  const splitSpan = (x0: number, x1: number): [number, number][] => {
    const sw = x1 - x0 + 1;
    if (sw / Math.max(1, cropH) <= 1.05) return [[x0, x1]];
    const a = x0 + Math.floor(sw * 0.28);
    const b = x0 + Math.floor(sw * 0.72);
    let bestX = Math.floor((x0 + x1) / 2);
    let bestVal = Infinity;
    for (let x = a; x <= b; x++) {
      if (colInk[x - minX] < bestVal) {
        bestVal = colInk[x - minX];
        bestX = x;
      }
    }
    if (bestX <= x0 || bestX >= x1) return [[x0, x1]];
    return [...splitSpan(x0, bestX), ...splitSpan(bestX + 1, x1)];
  };

  const tightCrops: CropBox[] = [];
  for (const [sx0, sx1] of spans.flatMap(([a, b]) => splitSpan(a, b))) {
    let bx0 = sx1;
    let bx1 = sx0;
    let by0 = maxY;
    let by1 = minY;
    let count = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = sx0; x <= sx1; x++) {
        if (mask[y * w + x]) {
          count++;
          if (x < bx0) bx0 = x;
          if (x > bx1) bx1 = x;
          if (y < by0) by0 = y;
          if (y > by1) by1 = y;
        }
      }
    }
    if (count > 0 && bx1 >= bx0 && by1 >= by0) {
      tightCrops.push({ x0: bx0, y0: by0, x1: bx1, y1: by1 });
    }
  }

  return tightCrops;
}

export function recognizeClueDigits(
  norm: Uint8ClampedArray,
  w: number,
  h: number
): DigitRecognitionResult {
  const crops = splitDigitCrops(norm, w, h);
  if (crops.length === 0) {
    return { text: "", value: null, confidence: 0 };
  }

  const templates = getTemplates();
  const allowMystery = crops.length === 1;
  let text = "";
  let minConfidence = 100;

  for (const crop of crops) {
    const cw = crop.x1 - crop.x0 + 1;
    const ch = crop.y1 - crop.y0 + 1;
    const ink = new Float32Array(cw * ch);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const v = norm[(crop.y0 + y) * w + (crop.x0 + x)];
        ink[y * cw + x] = (255 - v) / 255;
      }
    }

    const aspectRatio = cw / Math.max(1, ch);
    const { boxVec, arVec } = buildFeatures(ink, cw, ch, aspectRatio);

    // Index 0..9 = digits 0..9, index 10 = '?'
    const bestScore = new Float32Array(11).fill(-Infinity);
    for (const tmpl of templates) {
      if (tmpl.digit === -1 && !allowMystery) continue;
      const slot = tmpl.digit === -1 ? 10 : tmpl.digit;
      const arPen =
        Math.abs(
          Math.log(Math.max(0.2, aspectRatio) / Math.max(0.2, tmpl.aspectRatio))
        ) * 0.25;
      const score =
        0.5 * dotProduct(boxVec, tmpl.boxVec) +
        0.5 * dotProduct(arVec, tmpl.arVec) -
        arPen;
      if (score > bestScore[slot]) {
        bestScore[slot] = score;
      }
    }

    let topSlot = 0;
    let topScore = -Infinity;
    let secondScore = -Infinity;
    const limit = allowMystery ? 10 : 9;
    for (let slot = 0; slot <= limit; slot++) {
      if (bestScore[slot] > topScore) {
        secondScore = topScore;
        topScore = bestScore[slot];
        topSlot = slot;
      } else if (bestScore[slot] > secondScore) {
        secondScore = bestScore[slot];
      }
    }

    const margin = topScore - secondScore;
    const digitConf = Math.max(
      0,
      Math.min(99, Math.round(topScore * 85 + Math.min(0.25, margin) * 60))
    );
    if (digitConf < minConfidence) minConfidence = digitConf;

    if (topSlot === 10) {
      return {
        text: "?",
        value: MYSTERY,
        confidence: digitConf,
      };
    }

    text += String(topSlot);
  }

  const parsed = Number.parseInt(text, 10);
  return {
    text,
    value: Number.isInteger(parsed) ? parsed : null,
    confidence: crops.length > 0 ? minConfidence : 0,
  };
}
