document.querySelectorAll('[data-story-kind]').forEach(button=>button.addEventListener('click',()=>{
 const title=button.dataset.storyTitle;
 if(button.dataset.storyKind==='talent'){
 openTalent('singer');document.querySelector('#talent-form [name="Additional notes"]').value='I would like to discuss a live programme inspired by '+title+'.\nOur requirements: ';
 }else{
 const form=document.querySelector('#lead-form');form.elements.brief.value='I would like to discuss an event inspired by '+title+'.\nOur objective: ';
 openLead(button.dataset.storyKind);
 }
}));
