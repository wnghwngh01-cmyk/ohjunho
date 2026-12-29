// The 31 swords of 검 강화 (level 0 to 30). Names, descriptions and pictures are the user's final version of 2026-12-29.
// Source: docs/forge/stages.json, pictures in assets/forge/NN.webp. Chapter colours live in assets/forge-stitch.css ([data-forge-chapter]).
// Odds, prices and saved levels belong to the server and are not in this file.
(function(global){
  'use strict';
  const CHAPTERS=['서랍 속','숲','바다','시간과 불','하늘','신화'];
  const STAGES=[
    {name:'금 간 고철검',copy:'보석은 빠지고 날은 나갔다. 그래도 버릴 수가 없다.',alt:'이가 빠지고 금이 간 회색 철검. 손잡이 위 보석 자리는 빈 구멍',chapter:1,glow:0},
    {name:'오리 뿅망치',copy:'공격력 1. 대신 맞은 쪽이 먼저 웃는다.',alt:'오리 얼굴이 달린 빨간 장난감 뿅망치',chapter:1,glow:0},
    {name:'일기장에 꽂힌 검',copy:'뽑을 수 있는 사람은 오늘 일기를 쓴 사람뿐이다.',alt:'펼친 일기장에 꽂힌 종이검. 크레용 그림이 그려진 종이와 종이학이 흩날림',chapter:1,glow:0},
    {name:'만능 주머니칼',copy:'칼만 꺼내려 했는데 숟가락까지 따라 나왔다.',alt:'칼, 숟가락, 가위, 칫솔이 한꺼번에 펼쳐진 빨간 주머니칼',chapter:1,glow:0},
    {name:'누더기 곰 기사',copy:'잃어버린 줄 알았던 인형이 나를 지키러 돌아왔다.',alt:'투구를 쓰고 냄비 뚜껑과 바늘 검을 든 누더기 곰인형',chapter:1,glow:0},
    {name:'잉크용 만년필',copy:'마침표를 찍는 순간, 잉크가 눈을 떴다.',alt:'푸른 잉크 용이 몸을 감은 금촉 만년필',chapter:1,glow:0.38,ring:true},
    {name:'낮잠 자는 여우',copy:'꼬리가 칼날이다. 깨우지만 않으면 안전하다.',alt:'풀잎 위에서 자는 아기 여우와 불꽃처럼 솟은 큰 꼬리',chapter:2,glow:0.28},
    {name:'삐친 고슴도치',copy:'화나면 철퇴, 풀리면 사과를 나눠 준다.',alt:'가시에 사과를 꽂고 볼을 부풀린 고슴도치 철퇴',chapter:2,glow:0.29},
    {name:'꿀벌 대검',copy:'침이 너무 커서 날아갈 때마다 뒤로 넘어진다.',alt:'벌침이 꿀 흐르는 벌집 대검인 화난 꿀벌',chapter:2,glow:0.31},
    {name:'초승달 아기 토끼',copy:'아직 작아서 매달려만 있다. 달이 다 차면 두고 보자.',alt:'별이 달린 초승달 지팡이에 매달린 하얀 아기 토끼',chapter:2,glow:0.32},
    {name:'벚꽃 뿔 사슴',copy:'뿔을 한 번 휘두르면 그 숲만 봄이 된다.',alt:'벚꽃이 핀 거대한 뿔 사이에 초록 보석이 뜬 사슴',chapter:2,glow:0.46,ring:true},
    {name:'진주 문 집게',copy:'진주를 노린 사람은 많았다. 가져간 사람은 없다.',alt:'빛나는 진주를 문 거대한 붉은 집게발',chapter:3,glow:0.36},
    {name:'파도 타는 펭귄',copy:'파도가 칼날이고 펭귄이 조종사다. 브레이크는 없다.',alt:'파도 모양 칼날 위에서 서핑하는 펭귄',chapter:3,glow:0.37},
    {name:'해적 문어 선장',copy:'칼집이 없다. 다리가 여덟이라 전부 들고 다닌다.',alt:'해적 모자를 쓰고 다리마다 무기를 든 보라색 문어',chapter:3,glow:0.39},
    {name:'맴도는 쌍둥이 잉어',copy:'서로의 꼬리를 쫓다가 세상에서 가장 둥근 칼이 됐다.',alt:'물의 구슬을 돌며 고리 칼날이 된 잉어 두 마리',chapter:3,glow:0.4},
    {name:'등대를 업은 고래',copy:'길 잃은 배가 있으면 등대가 직접 헤엄쳐 간다.',alt:'등에 등대를 지고 물의 고리에서 솟는 별무늬 고래',chapter:3,glow:0.54,ring:true},
    {name:'성질 급한 뻐꾸기',copy:'정각을 알린다. 부리로.',alt:'시계집에서 튀어나와 소리치는 파란 뻐꾸기',chapter:4,glow:0.44},
    {name:'모래시계의 정령',copy:'시간을 되돌려 달라고 하면 화부터 낸다.',alt:'깨진 모래시계에서 두 팔이 칼날인 황금 모래 정령이 나온 모습',chapter:4,glow:0.45},
    {name:'마그마 골렘',copy:'걸음은 느리다. 땅이 먼저 갈라지니 상관없다.',alt:'등에서 불을 뿜으며 용암 대검을 든 바위 골렘',chapter:4,glow:0.47},
    {name:'선로 없는 기관차',copy:'다음 역은 없다. 앞에 있는 쪽이 비켜야 한다.',alt:'앞머리가 황금 칼날인 증기기관차',chapter:4,glow:0.48},
    {name:'불을 삼킨 용',copy:'숨을 들이쉬면 칼집, 내쉬면 칼날.',alt:'금빛 손잡이를 감고 날개를 펼친 뿔 달린 붉은 용이 거대한 불의 칼날을 토하는 검',chapter:4,glow:0.62,ring:true},
    {name:'집을 삼킨 회오리',copy:'안에 집이 한 채 있다. 불이 켜져 있으니 살살 휘두를 것.',alt:'불 켜진 집과 놀란 소가 휘말린 회오리',chapter:5,glow:0.52},
    {name:'천둥 호랑이',copy:'번개가 보였다면 늦었다. 포효는 그다음에 온다.',alt:'등에 황금 번개를 세우고 먹구름을 박차며 뛰어나오는 백호. 줄무늬가 푸른 번개',chapter:5,glow:0.53},
    {name:'우주 고양이',copy:'행성을 실뭉치인 줄 안다. 하나는 벌써 잃어버렸다.',alt:'은하 무늬 털에 금빛 눈을 가진 고양이가 토성을 앞발로 굴리는 모습. 꼬리 끝에 초승달 모양의 보랏빛 칼날이 달림',chapter:5,glow:0.55},
    {name:'떡 찧던 달토끼',copy:'달이 꽉 찼다. 9강에서 매달려 있던 그 토끼도 다 컸다.',alt:'보름달 앞에서 불붙은 떡메를 휘두르는 토끼',chapter:5,glow:0.56,callback:9,callbackCopy:'9강의 그 토끼'},
    {name:'토성 철퇴',copy:'토성을 통째로 매달았다. 한 바퀴 휘두르면 하루가 지난다.',alt:'사슬 끝에 톱날 고리를 두른 금 간 토성이 매달려 황금 불꼬리를 끄는 철퇴',chapter:5,glow:0.7,ring:true},
    {name:'잠에서 깬 구미호',copy:'6강에서 자던 그 여우다. 누가 깨웠는지 묻고 있다.',alt:'푸른 불꽃이 타는 꼬리 아홉 개를 펼치고 앉은 흰 여우',chapter:6,glow:0.6,callback:6,callbackCopy:'6강의 그 여우'},
    {name:'꺼지지 않는 불사조',copy:'한쪽 날개는 어제 타 버렸고, 한쪽 날개는 방금 태어났다.',alt:'검은 재로 부서지는 왼쪽 날개와 황금 불꽃으로 돋아나는 오른쪽 날개를 펼친 불사조',chapter:6,glow:0.61},
    {name:'산을 업은 거북 영감',copy:'검을 뽑아도 되냐고 물었더니, 백 년 뒤에 끄덕였다.',alt:'흰 수염을 휘날리며 구름 위를 헤엄치는 늙은 거북. 등에 성과 폭포가 있는 산과 초록 수정검을 얹음',chapter:6,glow:0.63},
    {name:'태양을 문 사자',copy:'아침이면 해를 뱉고, 저녁이면 도로 삼킨다.',alt:'불꽃 갈기에 황금 햇살 고리를 두르고 입안에 태양을 문 흰 사자',chapter:6,glow:0.64},
    {name:'하루를 담은 검',copy:'금은 황금이 되고 빈 구멍엔 태양이 떴다. 버리지 않길 잘했다.',alt:'0강과 같은 모양의 검. 금은 녹은 황금, 보석 구멍은 태양, 칼날은 노을에서 은하로 이어지고 용과 고래가 지킴',chapter:6,glow:0.78,ring:true,callback:0,callbackCopy:'0강의 그 검'}
  ];
  const at=level=>STAGES[Math.max(0,Math.min(30,Math.trunc(Number(level))||0))];
  const image=level=>`./assets/forge/${String(STAGES.indexOf(at(level))).padStart(2,'0')}.webp`;
  global.HaruForgeStages={CHAPTERS,STAGES,at,image,chapterName:level=>CHAPTERS[at(level).chapter-1]};
})(typeof window==='undefined'?globalThis:window);
