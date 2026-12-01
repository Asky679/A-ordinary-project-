export const cityPlaces = [
  {id:'studio',x:32,y:45,doorX:35,doorY:59,name:'简历工作室',short:'工作室',detail:'整理项目、技能与实习经历，让你的下一份简历更清楚。',type:'窗前书桌 · 简历编辑',href:'#studio',work:'#studio?work=1'},
  {id:'jobs',x:54.5,y:19.5,doorX:54.5,doorY:23,name:'职业天文馆',short:'天文馆',detail:'从职业方向、岗位要求和技能差距，找到值得投入的下一站。',type:'观景穹顶 · 职业探索',href:'#jobs?lobby=1',work:'#jobs?work=1'},
  {id:'interview',x:70.5,y:58,doorX:72,doorY:68,name:'面试咖啡馆',short:'咖啡馆',detail:'选一张桌子练习表达，把每一次对话变成下一次的底气。',type:'窗边圆桌 · 面试练习',href:'#interview',work:'#interview?work=1'},
  {id:'growth',x:21.5,y:64,doorX:24,doorY:81,name:'成长花园',short:'花园',detail:'回看练习与诊断，让每一点积累都有迹可循。',type:'玻璃温室 · 成长记录',href:'#growth',work:'#growth?work=1'},
  {id:'project',x:83.2,y:56,doorX:83.2,doorY:54,name:'项目观察室',short:'观察室',detail:'沿着真实源码和证据，练习讲清设计、实现与边界。',type:'联桥走廊 · 源码追问',href:'#project',work:'#project?work=1'},
];
const paths={studio:'M5 3h10v14H5zM8 7h4M8 10h4M8 13h4',jobs:'m10 2 2.2 5.8L18 10l-5.8 2.2L10 18l-2.2-5.8L2 10l5.8-2.2z',interview:'M4 7h11v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM15 8h1a2 2 0 0 1 0 4h-1M7 3v2m4-2v2',growth:'M10 17V9m0 4C3 13 3 6 3 6s7-1 7 6m0-2c0-6 7-7 7-7s1 7-7 8',project:'M3 7h14v10H3zM7 7V3h6v4m-6 4-2 2 2 2m6-4 2 2-2 2'};
export const placeIcon=id=>`<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
export const roomAsset=id=>`/atelier/visuals/golden-${id}.png`;

// Add only real generated/owned media here. An empty entry uses the photographic transition.
export const entranceVideos = {studio:'',jobs:'',interview:'',growth:'',project:''};
