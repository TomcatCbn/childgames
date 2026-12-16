/**
 * 「心情小管家」关卡与情境。
 *
 * 前半（emo-01 ~ emo-04）：看情境图 + 一句描述，选出他/她现在的心情（开心 / 难过 / 生气 / 害怕）；
 * 后半（emo-05 ~ emo-08）：选对心情后追问「如果是你，会怎么做？」——选一个暖心的办法，
 * 选了不太合适的不会「判错扣分」，而是温和地说说为什么，再换一个试试。
 *
 * 情绪没有「坏情绪」：先认出它，再学着好好表达和应对。
 */

export type EmotionId = 'happy' | 'sad' | 'angry' | 'scared';

export const EMOTIONS: EmotionId[] = ['happy', 'sad', 'angry', 'scared'];

export const EMOTION_LABEL: Record<EmotionId, string> = {
  happy: '开心',
  sad: '难过',
  angry: '生气',
  scared: '害怕',
};

export interface ActChoice {
  emoji: string;
  text: string;
  /** 是不是暖心的、可行的办法（可以不止一个） */
  good: boolean;
  feedback: string;
}

export interface EmotionRound {
  /** 情境小图（emoji 组合） */
  scene: string;
  /** 一句情境描述（可以点「听一听」朗读） */
  story: string;
  feeling: EmotionId;
  /** 同一题错两次后的提示 */
  hint: string;
  /** 选对心情后的肯定与说明 */
  goodFeedback: string;
  /** 大班关卡：接下来可以怎么做（2 个暖心办法 + 1 个不太合适的） */
  choices?: ActChoice[];
}

export interface EmotionLevel {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  rounds: EmotionRound[];
  parTimeSec: number;
}

const act = (emoji: string, text: string, good: boolean, feedback: string): ActChoice => ({
  emoji,
  text,
  good,
  feedback,
});

export const EMOTION_LEVELS: EmotionLevel[] = [
  {
    id: 'emo-01',
    name: '认识小情绪',
    difficulty: 0,
    tip: '看看发生了什么事，再猜猜他现在是什么心情。',
    rounds: [
      {
        scene: '🎂🎁🎈',
        story: '今天过生日，收到好多礼物，他笑得合不拢嘴。',
        feeling: 'happy',
        hint: '收到礼物、过生日，心里是什么感觉？',
        goodFeedback: '对啦！收到礼物，他特别开心。',
      },
      {
        scene: '🧸🔍💧',
        story: '最喜欢的小熊不见了，他找了好久，眼泪都掉下来了。',
        feeling: 'sad',
        hint: '找不到心爱的小熊，心里酸酸的，是什么感觉？',
        goodFeedback: '对啦！小熊不见了，他很难过。',
      },
      {
        scene: '⚡🌩️🛏️',
        story: '外面打雷又闪电，他赶快躲到被子里，捂住耳朵。',
        feeling: 'scared',
        hint: '打雷的时候躲起来，心里怦怦跳，是什么感觉？',
        goodFeedback: '对啦！打雷了，他有点害怕。',
      },
    ],
    parTimeSec: 55,
  },
  {
    id: 'emo-02',
    name: '小脸上的秘密',
    difficulty: 1,
    tip: '看他的动作和表情：攥拳头、咧嘴笑、不敢动……都在告诉我们他的心情。',
    rounds: [
      {
        scene: '🧱💥',
        story: '刚搭好的积木被弟弟碰倒了，他攥紧小拳头，脸都气红了。',
        feeling: 'angry',
        hint: '积木被碰倒了，他又攥拳头又脸红，是什么感觉？',
        goodFeedback: '对啦！积木被碰倒，他生气了。',
      },
      {
        scene: '🎨🌟👏',
        story: '画完一幅画，老师夸他画得真好看，他咧开嘴笑了。',
        feeling: 'happy',
        hint: '被老师夸奖的时候，心里像吃了蜜一样，是什么感觉？',
        goodFeedback: '对啦！被夸奖了，他很开心。',
      },
      {
        scene: '🛒🐕❓',
        story: '在超市里一回头，找不到妈妈了，他站在那里不敢动。',
        feeling: 'scared',
        hint: '找不到妈妈的时候，心里会不会怦怦跳？',
        goodFeedback: '对啦！找不到妈妈，他有点害怕。',
      },
    ],
    parTimeSec: 70,
  },
  {
    id: 'emo-03',
    name: '什么时候会这样',
    difficulty: 2,
    tip: '先读一读或听一听故事，再想想：换成是你，心里会怎么样？',
    rounds: [
      {
        scene: '🍬🚫',
        story: '妈妈说糖吃多了牙齿会疼，不可以再吃了，他跺着脚大喊「不行！」',
        feeling: 'angry',
        hint: '想要的东西得不到，又跺脚又大喊，是什么感觉？',
        goodFeedback: '对啦！不能吃糖，他生气了。',
      },
      {
        scene: '🏫🐶',
        story: '好朋友今天没来幼儿园，没人一起搭积木，他趴在桌子上不说话。',
        feeling: 'sad',
        hint: '好朋友没来，一个人孤零零的，心里是什么感觉？',
        goodFeedback: '对啦！好朋友没来，他有点难过。',
      },
      {
        scene: '🎤👀',
        story: '要在全班小朋友面前唱歌，他的手心都出汗了，不敢走上台。',
        feeling: 'scared',
        hint: '要在大家面前表演，心怦怦跳，是什么感觉？',
        goodFeedback: '对啦！要上台表演，他有点害怕。',
      },
    ],
    parTimeSec: 80,
  },
  {
    id: 'emo-04',
    name: '心情小侦探',
    difficulty: 2,
    tip: '有时候同一种表情藏着不一样的心情，仔细看看发生了什么事。',
    rounds: [
      {
        scene: '🏃🥇🎉',
        story: '跑步比赛得了第一名，他高兴得跳了起来！',
        feeling: 'happy',
        hint: '得了第一名，高兴得跳起来，是什么感觉？',
        goodFeedback: '对啦！得了第一名，他开心极了。',
      },
      {
        scene: '🏺💥',
        story: '他不小心把妈妈的花瓶打碎了，心里怦怦直跳，怕被批评。',
        feeling: 'scared',
        hint: '打碎了花瓶，心里怦怦直跳，是害怕还是开心？',
        goodFeedback: '对啦！打碎花瓶，他心里很害怕。',
      },
      {
        scene: '📺⏰',
        story: '说好只看十分钟动画片，时间到了要关掉，他气得直跺脚。',
        feeling: 'angry',
        hint: '还想看却不能看，气得直跺脚，是什么感觉？',
        goodFeedback: '对啦！不能继续看动画片，他生气了。',
      },
    ],
    parTimeSec: 80,
  },
  {
    id: 'emo-05',
    name: '难过的时候怎么办',
    difficulty: 3,
    tip: '先猜猜他的心情，再想一想：如果是你，会怎么让他好受一点？',
    rounds: [
      {
        scene: '🧱💥',
        story: '搭好的积木被碰倒了，他坐在地上掉眼泪。',
        feeling: 'sad',
        hint: '积木倒了，他掉眼泪，心里是什么感觉？',
        goodFeedback: '对啦！积木倒了，他很难过。',
        choices: [
          act('🤝', '一起帮他把积木重新搭好', true, '有人帮忙，心里会好受很多。'),
          act('😂', '笑他搭得不好', false, '被笑话会更难过。'),
          act('🙈', '假装没看见他', false, '他一个人会更孤单。'),
        ],
      },
      {
        scene: '🎂🎁',
        story: '今天他过生日，收到了好多礼物，笑得眼睛弯弯的。',
        feeling: 'happy',
        hint: '过生日收到礼物，他笑得眼睛弯弯，是什么感觉？',
        goodFeedback: '对啦！过生日收到礼物，他很开心。',
        choices: [
          act('👏', '跟他说「生日快乐」', true, '分享快乐，快乐会变成两份。'),
          act('😶', '转过身不理他', false, '开心的时候，也希望有人一起高兴呀。'),
          act('😠', '说他有什么了不起', false, '这样说会让人很受伤。'),
        ],
      },
      {
        scene: '⚡🌩️',
        story: '打雷了，他害怕地躲在角落里发抖。',
        feeling: 'scared',
        hint: '打雷了，他躲在角落发抖，是什么感觉？',
        goodFeedback: '对啦！打雷的时候，他很害怕。',
        choices: [
          act('🫂', '陪在他身边，轻轻抱抱他', true, '有人陪着，就没那么怕了。'),
          act('👻', '学怪兽的声音吓他', false, '这样他会更害怕。'),
          act('🙉', '捂住耳朵不理他', false, '害怕的时候，最需要有人陪。'),
        ],
      },
    ],
    parTimeSec: 105,
  },
  {
    id: 'emo-06',
    name: '生气的时候怎么办',
    difficulty: 4,
    tip: '生气是很正常的感觉，但要找一个不伤害自己、也不伤害别人的办法。',
    rounds: [
      {
        scene: '🧱💥',
        story: '弟弟碰倒了他搭的积木，他气得握紧了拳头。',
        feeling: 'angry',
        hint: '积木被碰倒，他气得握拳，是什么感觉？',
        goodFeedback: '对啦！积木被碰倒，他生气了。',
        choices: [
          act('🌬️', '先深呼吸，在心里数到五', true, '先停一停，怒气会慢慢变小。'),
          act('👊', '伸手推弟弟一下', false, '动手会让人受伤，事情会更糟。'),
          act('🗣️', '大声说「我很生气，请别碰我的积木」', true, '把生气好好说出来，比动手有用。'),
        ],
      },
      {
        scene: '🏞️🚫',
        story: '本来约好去公园玩，突然下雨去不成了，他一下子火了。',
        feeling: 'angry',
        hint: '约好去玩却去不成，他一下子火了，是什么感觉？',
        goodFeedback: '对啦！去不成公园，他有点生气。',
        choices: [
          act('🌬️', '深呼吸，想一想下雨天在家也能玩什么', true, '换个想法，心情会好起来。'),
          act('😤', '把玩具扔得满地都是', false, '扔东西会弄坏玩具，事情也没变好。'),
          act('💬', '跟妈妈说「我好想去公园，有点失望」', true, '把失望说出来，大人会理解你。'),
        ],
      },
      {
        scene: '🎤👀',
        story: '要上台表演了，他紧张得手心冒汗，不敢上去。',
        feeling: 'scared',
        hint: '要上台了，手心冒汗不敢上去，是什么感觉？',
        goodFeedback: '对啦！要上台表演，他有点害怕。',
        choices: [
          act('💪', '深呼吸，轻轻说「我可以试试」', true, '给自己打打气，勇气就来了。'),
          act('🙅', '一直说「我不行我不行」', false, '还没试就说不行，会越来越没信心。'),
          act('🤝', '请老师或好朋友陪着一起上去', true, '找人帮忙，也是勇敢的办法。'),
        ],
      },
    ],
    parTimeSec: 115,
  },
  {
    id: 'emo-07',
    name: '伤心的时候怎么办',
    difficulty: 4,
    tip: '难过的时候不用憋着：说出来、找人陪，或者想个让自己舒服一点的办法。',
    rounds: [
      {
        scene: '🚚🧸',
        story: '最好的朋友要搬家去别的城市了，他抱着玩具不说话。',
        feeling: 'sad',
        hint: '好朋友要搬走了，他抱着玩具不说话，是什么感觉？',
        goodFeedback: '对啦！好朋友要搬走了，他很难过。',
        choices: [
          act('✉️', '和他约好写信、打视频电话', true, '离得远了，还是好朋友。'),
          act('🚪', '把自己关起来，谁都不理', false, '难过的时候，可以说出来，让大人抱抱你。'),
          act('📖', '一起做一本纪念小相册', true, '把美好的回忆留下来，心里会暖暖的。'),
        ],
      },
      {
        scene: '🖍️',
        story: '他借了同学的彩笔，不小心弄坏了，心里怦怦跳，怕同学生气。',
        feeling: 'scared',
        hint: '弄坏了同学的彩笔，心里怦怦跳，是什么感觉？',
        goodFeedback: '对啦！弄坏了别人的彩笔，他心里很害怕。',
        choices: [
          act('🙇', '主动告诉老师，跟同学说对不起', true, '承认错误需要勇气，大家会原谅你的。'),
          act('🙈', '把彩笔藏起来，假装不知道', false, '藏起来，心里会更不安。'),
          act('🛠️', '请大人帮忙一起修一修', true, '一起想办法，事情会解决。'),
        ],
      },
      {
        scene: '🎂🎉',
        story: '好朋友邀请他参加生日会，他开心得哼起了歌。',
        feeling: 'happy',
        hint: '被好朋友邀请，开心得哼歌，是什么感觉？',
        goodFeedback: '对啦！被好朋友邀请，他很开心。',
        choices: [
          act('🎁', '挑一份小礼物，送上祝福', true, '用心准备礼物，朋友会很开心。'),
          act('😒', '说「生日会一点意思都没有」', false, '这样说会让朋友伤心。'),
          act('🎈', '帮忙一起布置房间', true, '一起动手，生日会更好玩。'),
        ],
      },
    ],
    parTimeSec: 115,
  },
  {
    id: 'emo-08',
    name: '心情小管家大挑战',
    difficulty: 5,
    tip: '认出心情、说出感受、再选一个暖心的办法——你就是最棒的心情小管家。',
    rounds: [
      {
        scene: '🏗️💥',
        story: '他花了好久搭的高塔哗啦一下塌了，他愣在那里，眼看就要哭了。',
        feeling: 'sad',
        hint: '辛苦搭的高塔塌了，他愣在那里想哭，是什么感觉？',
        goodFeedback: '对啦！高塔塌了，他很难过。',
        choices: [
          act('🌬️', '先深呼吸，让自己平静下来', true, '先冷静下来，再想办法。'),
          act('🧱', '看看为什么会倒，再搭一次', true, '再试一次，就离成功更近。'),
          act('🦶', '气得把积木踢得满天飞', false, '踢积木会让自己更生气，还会弄乱。'),
        ],
      },
      {
        scene: '🚶🚶',
        story: '排队洗手的时候，有人一下子插到了他前面。',
        feeling: 'angry',
        hint: '有人插到他前面，他心里不舒服，是什么感觉？',
        goodFeedback: '对啦！被人插队，他有点生气。',
        choices: [
          act('🗣️', '提醒他「请排队，我在你前面」', true, '好好说，比动手有用。'),
          act('🙋', '请老师来帮忙', true, '自己说不清楚时，找大人帮忙很聪明。'),
          act('👊', '把他用力推出去', false, '推人会受伤，也不对。'),
        ],
      },
      {
        scene: '📖',
        story: '轮到他上台讲故事了，他的心跳得很快，手都凉了。',
        feeling: 'scared',
        hint: '心跳得很快、手都凉了，是什么感觉？',
        goodFeedback: '对啦！要上台讲故事，他有点害怕。',
        choices: [
          act('💪', '先深呼吸，对自己说「我准备好了」', true, '给自己加油，勇气会变多。'),
          act('🤝', '请好朋友陪着一起上台', true, '有朋友陪着，心里踏实多了。'),
          act('🏃', '偷偷跑掉躲起来', false, '躲起来虽然不怕了，但下次还是不敢。'),
        ],
      },
    ],
    parTimeSec: 135,
  },
];
