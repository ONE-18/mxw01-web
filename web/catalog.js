/** @typedef {{path:string,weight:string,style:'normal'|'italic'}} SourceFace */
/** @typedef {{id:string,family:string,label:string,category:string,package:string,version:string,faces:SourceFace[],synthetic:string}} FontFamily */
// Dependency paths only: build emits browser metadata with content-addressed local URLs.
const variable=(id,name,category,italic=true,version='5.3.0',label=name)=>({
 id,family:`"MX ${name}"`,label,category,package:`@fontsource-variable/${id}`,version,
 faces:(italic?['normal','italic']:['normal']).map(style=>({path:`files/${id}-latin-wght-${style}.woff2`,weight:'400 700',style})),
 synthetic:italic?'':'Cursiva sintetizada.'
});
const fixed=(id,name,category,bold=false,italic=false,label=name)=>({
 id,family:`"MX ${name}"`,label,category,package:`@fontsource/${id}`,version:'5.3.0',
 faces:(italic?['normal','italic']:['normal']).flatMap(style=>(bold?[400,700]:[400]).map(weight=>({path:`files/${id}-latin-${weight}-${style}.woff2`,weight:String(weight),style}))),
 synthetic:[!bold?'Negrita sintetizada.':'',!italic?'Cursiva sintetizada.':''].filter(Boolean).join(' ')
});
/** @type {FontFamily[]} */
export const catalog=[
 fixed('lato','Lato','Sans',true,true,'Lato · moderna'),
 variable('merriweather','Merriweather','Serif',true,'5.3.0','Merriweather · clásica'),
 variable('roboto-mono','Roboto Mono','Mono',true,'5.3.0','Roboto Mono · técnica'),
 variable('oswald','Oswald','Condensada',false,'5.3.0','Oswald · condensada'),
 variable('caveat','Caveat','Manuscrita',false,'5.3.0','Caveat · manuscrita'),
 fixed('pacifico','Pacifico','Caligráfica',false,false,'Pacifico · caligráfica'),
 variable('inter','Inter','Sans'),
 variable('roboto','Roboto','Sans'),
 variable('open-sans','Open Sans','Sans'),
 variable('nunito','Nunito','Sans'),
 variable('montserrat','Montserrat','Sans'),
 variable('raleway','Raleway','Sans'),
 variable('work-sans','Work Sans','Sans'),
 variable('dm-sans','DM Sans','Sans'),
 variable('source-sans-3','Source Sans 3','Sans',true,'5.3.1'),
 variable('archivo','Archivo','Sans'),
 variable('libre-franklin','Libre Franklin','Sans'),
 variable('lora','Lora','Serif'),
 variable('bitter','Bitter','Serif'),
 variable('playfair-display','Playfair Display','Serif'),
 variable('source-serif-4','Source Serif 4','Serif',true,'5.3.1'),
 variable('roboto-slab','Roboto Slab','Serif',false),
 variable('fira-code','Fira Code','Mono',false),
 variable('jetbrains-mono','JetBrains Mono','Mono'),
 variable('dancing-script','Dancing Script','Caligráfica',false),
 fixed('satisfy','Satisfy','Caligráfica'),
 fixed('amatic-sc','Amatic SC','Manuscrita',true),
 fixed('permanent-marker','Permanent Marker','Manuscrita'),
 fixed('anton','Anton','Condensada'),
 fixed('bebas-neue','Bebas Neue','Condensada')
];
