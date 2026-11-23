const categories={pictures:'图像',sprites:'界面图集',animated:'GIF 动画',films:'影片与预览图',movies:'原始影片','download-pictures':'追加资源图像',editable:'可编辑模型、贴图与骨骼','original-art':'原始美术与动画','theme-previews':'网页实拍'};
const list=document.querySelector('#packs'),select=document.querySelector('#category');
const release='https://github.com/auenger/hpm/releases/download/memorial-assets/';
for(const [key,title] of Object.entries(categories))select.add(new Option(title,key));
function render(){
 list.replaceChildren();
 const rows=volumes.filter(r=>r[0].replace(/-\d+\.zip$/,'')===select.value);
 document.querySelector('#packCount').textContent=rows.length+' 个分卷';
 for(const [file,count,bytes,first,last] of rows){
   const line=document.createElement('details'),label=document.createElement('summary'),path=document.createElement('p'),download=document.createElement('a');
   label.textContent=file+' · '+(bytes/1048576).toFixed(1)+' MiB · '+count.toLocaleString()+' 个文件';
   path.textContent=first+' … '+last;download.textContent='下载 ZIP';download.href=release+file;
   line.append(label,path,download);list.append(line)
 }
}
select.onchange=render;render()
