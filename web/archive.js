function eventBrief(type,reference=''){
 const form=document.querySelector('#lead-form');
 form.elements.event.value=type;
 if(reference)form.elements.brief.value='I would like to discuss an event inspired by '+reference+'.\nOur objective: ';
 openLead('proposal');
}
document.querySelectorAll('[data-event]').forEach(b=>b.onclick=()=>eventBrief(b.dataset.event));
const archiveGrid=document.querySelector('#archive-grid');
if(archiveGrid){
 const category=document.querySelector('#archive-category'), search=document.querySelector('#archive-search');
 const actions={'Conferences':['Plan my conference','Conference or summit'],'Launches':['Shape my launch','Brand or plant launch'],'Partner programmes':['Plan my partner programme','Customer or channel meet'],'Celebrations':['Create my celebration','Milestone celebration'],'Festivals':['Plan my festival','Festival or public event'],'Awards & engagement':['Design my programme','Awards or employee engagement'],'Activations & outreach':['Discuss an activation','Brand activation or influencer meet'],'Culture & entertainment':['Discuss entertainment','Entertainment or talent']};
 fetch('events.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(events=>{
 function render(){const q=search.value.trim().toLowerCase();const matches=events.filter(e=>(category.value==='all'||category.value===e.category)&&[e.name,e.place,e.category,e.year,e.kind].join(' ').toLowerCase().includes(q));
 archiveGrid.replaceChildren();document.querySelector('#archive-count').textContent=matches.length+' assignments and programme series';
 if(!matches.length){const p=document.createElement('p');p.textContent='No matching events. Try a different brand, destination or occasion.';archiveGrid.append(p)}
 for(const e of matches){const card=document.createElement('article');card.className='archive-card';
 if(e.image){const img=document.createElement('img');img.src='assets/'+e.image+'.webp';img.alt=e.name;img.loading='lazy';card.append(img)}
 const content=document.createElement('div');const tag=document.createElement('p');tag.className='eyebrow';tag.textContent=e.category;const title=document.createElement('h2');title.textContent=e.name;const place=document.createElement('p');place.className='archive-place';place.textContent=e.place||'From the Matrix event archive';const b=document.createElement('button');b.className='archive-cta';b.textContent=(actions[e.category]||['Discuss my event','Something else'])[0];b.onclick=()=>eventBrief((actions[e.category]||['Discuss my event','Something else'])[1],e.name+(e.place?' — '+e.place:''));content.append(tag,title,place,b);card.append(content);archiveGrid.append(card)} }
 search.addEventListener('input',render);category.addEventListener('change',render);render();
 }).catch(()=>{document.querySelector('#archive-count').textContent='The archive could not load. Please refresh or contact Matrix to discuss relevant credentials.'});
}
