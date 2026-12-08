export type SpecialReward={id:string;title:string;category:"Chibis";collection?:"christmas-2026";availableFrom?:number;availableUntil?:number;cost:number;description:string;artwork:string};
// January 5 is included in full in America/Chicago. Change this window for your event.
export const christmasCollection={id:"christmas-2026",title:"Christmas collection",availableFrom:Date.parse("2026-12-01T00:00:00-06:00"),availableUntil:Date.parse("2027-01-06T00:00:00-06:00"),closesLabel:"January 5, 2027"} as const;
const christmas={collection:christmasCollection.id,availableFrom:christmasCollection.availableFrom,availableUntil:christmasCollection.availableUntil};
export const specialRewards:SpecialReward[]=[
 {id:"special:fat-cat",title:"Little Friend",category:"Chibis",cost:5,description:"A friendly FFXIV chibi for your page.",artwork:"/default-chibi.png"},
 {id:"special:moogle",title:"Bard Buddy",category:"Chibis",cost:5,description:"A little companion for your next performance.",artwork:"/default-chibi.png"},
 {id:"special:carbuncle",title:"Encore Friend",category:"Chibis",cost:5,description:"Celebrate another song with a chibi sticker.",artwork:"/default-chibi.png"},
 {id:"special:collection",title:"Special Encore",category:"Chibis",cost:20,description:"A bonus collectible chibi reward.",artwork:"/default-chibi.png"},
 {id:"christmas:moogle",title:"Holiday Carol",category:"Chibis",cost:2,description:"A seasonal starter reward. Replace the generic artwork with your own.",artwork:"/default-chibi.png",...christmas},
 {id:"christmas:encore",title:"Winter Encore",category:"Chibis",cost:5,description:"A limited-time starter reward with replaceable artwork.",artwork:"/default-chibi.png",...christmas},
 {id:"christmas:sparkle",title:"Seasonal Sparkle",category:"Chibis",cost:5,description:"A little sparkle for your seasonal collection.",artwork:"/default-chibi.png",...christmas},
];
export const specialReward=(id:string)=>specialRewards.find(reward=>reward.id===id);

export const rewardAvailable=(reward:SpecialReward,now=Date.now())=>now>=(reward.availableFrom??-Infinity)&&now<(reward.availableUntil??Infinity);
export const visibleSpecialRewards=(owned:Iterable<string>,now=Date.now())=>{const collected=new Set(owned);return specialRewards.filter(reward=>collected.has(reward.id)||rewardAvailable(reward,now));};
