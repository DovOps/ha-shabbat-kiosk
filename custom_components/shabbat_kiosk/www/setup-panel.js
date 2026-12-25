import "./shabbat-kiosk-card.js";
import {entityOf} from "./kiosk-core.mjs";
import {selectedLanguage, rtl, localizedWords} from "./localization.mjs";
import {dashboardPlan, KIOSK_RESOURCE, provisionDashboard} from "./dashboard-setup.mjs";

const LABELS={
  en:{title:"Shabbat Kiosk",intro:"Set up your dashboard, display profiles and optional alert manager.",setup:"Dashboard setup",displays:"Display manager",alerts:"Oref manager",backup:"Configuration backup",settings:"Integration settings",
    admin:"Administrator access required.",unavailable:"Kiosk settings unavailable.",dashboardTitle:"Dashboard title",path:"Dashboard URL path",sidebar:"Show in sidebar",adminOnly:"Admin-only dashboard",includeTargets:"Include target views",
    views:"Dashboard views",create:"Create dashboard",retry:"Finish dashboard setup",manual:"Manual setup",resource:"JavaScript module resource",manualHelp:"For YAML resources, register the module manually and use this dashboard configuration.",
    confirmCreate:"Create this new dashboard and register its module resource if needed?",created:"Dashboard created. Open a view below.",conflict:"This dashboard path already exists. Choose a different path.",resourceConflict:"A resource with this URL has an incompatible type.",pending:"Dashboard created but configuration was not saved. Retry to finish this same dashboard.",manualNeeded:"Register the module manually or use YAML setup.",
    export:"Download configuration",file:"Choose configuration backup",review:"Review configuration",apply:"Import configuration",schedules:"Enable imported launch schedules",scheduleHelp:"Schedules are paused by default after import. Enable only after checking target mappings.",
    private:"The JSON file includes your kiosk preferences, source IDs, layouts and launch URLs. Keep it private.",
    replace:"Import replaces saved kiosk settings, profiles and target definitions. Runtime alert and simulation state are excluded.",
    profiles:"Profiles",layouts:"Layouts",targets:"Targets",previous:"Current configuration",paused:"Paused schedules",enabled:"Enabled schedules",missing:"Missing entities",offline:"Unavailable entities",devices:"Missing devices",flow:"Shabbat Flow sharing",oref:"Oref provider",on:"Enabled",off:"Disabled",
    confirmImport:"Replace the current kiosk configuration with this reviewed backup?",accepted:"Configuration saved. The integration will reload.",invalid:"Invalid or oversized configuration file.",failed:"Request failed.",downloaded:"Configuration downloaded.",
  },
  he:{title:"מסך שבת",intro:"הגדר את לוח הבקרה, פרופילי התצוגה ומנהל ההתרעות.",setup:"הגדרת לוח בקרה",displays:"ניהול תצוגות",alerts:"ניהול פיקוד העורף",backup:"גיבוי תצורה",settings:"הגדרות האינטגרציה",
    admin:"נדרשת הרשאת מנהל.",unavailable:"הגדרות מסך שבת אינן זמינות.",dashboardTitle:"שם לוח הבקרה",path:"נתיב לוח הבקרה",sidebar:"הצגה בסרגל הצד",adminOnly:"לוח למנהלים בלבד",includeTargets:"כלול תצוגות יעדים",views:"תצוגות לוח הבקרה",
    create:"יצירת לוח בקרה",retry:"השלמת הגדרת הלוח",manual:"הגדרה ידנית",resource:"משאב מודול JavaScript",manualHelp:"למשאבי YAML, רשום את המודול ידנית והשתמש בתצורת הלוח.",
    confirmCreate:"ליצור לוח חדש ולרשום את משאב המודול במידת הצורך?",created:"לוח הבקרה נוצר. פתח אחת מהתצוגות.",conflict:"נתיב הלוח כבר קיים. בחר נתיב אחר.",resourceConflict:"קיים משאב בכתובת זו מסוג לא מתאים.",pending:"הלוח נוצר אך תצורתו לא נשמרה. נסה להשלים אותו שוב.",manualNeeded:"רשום את המודול ידנית או השתמש בהגדרת YAML.",
    export:"הורדת תצורה",file:"בחירת גיבוי תצורה",review:"סקירת תצורה",apply:"ייבוא תצורה",schedules:"הפעל תזמונים מיובאים",scheduleHelp:"תזמונים מושהים כברירת מחדל. הפעל רק לאחר בדיקת היעדים.",
    private:"קובץ JSON כולל העדפות, מזהי מקורות, פריסות וכתובות הפעלה. שמור אותו בפרטיות.",replace:"הייבוא מחליף הגדרות, פרופילים ויעדים שמורים. מצב התרעות והדמיות אינו מיובא.",
    profiles:"פרופילים",layouts:"פריסות",targets:"יעדים",previous:"תצורה קיימת",paused:"תזמונים מושהים",enabled:"תזמונים פעילים",missing:"ישויות חסרות",offline:"ישויות לא זמינות",devices:"מכשירים חסרים",flow:"שיתוף Shabbat Flow",oref:"מקור פיקוד העורף",on:"פעיל",off:"כבוי",
    confirmImport:"להחליף את תצורת מסך שבת בגיבוי שנבדק?",accepted:"התצורה נשמרה. האינטגרציה תיטען מחדש.",invalid:"קובץ תצורה לא תקין או גדול מדי.",failed:"הבקשה נכשלה.",downloaded:"התצורה הורדה.",
  },
  fr:{title:"Écran de Shabbat",intro:"Configurez votre tableau de bord, les profils et le gestionnaire d’alertes.",setup:"Configuration du tableau de bord",displays:"Gestion des affichages",alerts:"Gestion Oref",backup:"Sauvegarde de la configuration",settings:"Paramètres de l’intégration",
    admin:"Accès administrateur requis.",unavailable:"Paramètres indisponibles.",dashboardTitle:"Titre du tableau de bord",path:"Chemin URL",sidebar:"Afficher dans la barre latérale",adminOnly:"Réservé aux administrateurs",includeTargets:"Inclure les vues des cibles",views:"Vues du tableau de bord",
    create:"Créer le tableau de bord",retry:"Terminer la configuration",manual:"Configuration manuelle",resource:"Ressource module JavaScript",manualHelp:"Pour les ressources YAML, enregistrez le module manuellement puis utilisez cette configuration.",
    confirmCreate:"Créer ce tableau de bord et enregistrer le module si nécessaire ?",created:"Tableau de bord créé. Ouvrez une vue ci-dessous.",conflict:"Ce chemin existe déjà. Choisissez un autre chemin.",resourceConflict:"La ressource à cette URL a un type incompatible.",pending:"Tableau créé mais configuration non enregistrée. Réessayez de terminer.",manualNeeded:"Enregistrez le module manuellement ou utilisez YAML.",
    export:"Télécharger la configuration",file:"Choisir une sauvegarde",review:"Examiner la configuration",apply:"Importer la configuration",schedules:"Activer les planifications importées",scheduleHelp:"Les planifications sont suspendues par défaut. Vérifiez les cibles avant de les activer.",
    private:"Le JSON contient vos préférences, identifiants, dispositions et URL. Gardez-le privé.",replace:"L’import remplace les paramètres, profils et cibles. Les états d’alerte et de simulation sont exclus.",
    profiles:"Profils",layouts:"Dispositions",targets:"Cibles",previous:"Configuration actuelle",paused:"Planifications suspendues",enabled:"Planifications actives",missing:"Entités manquantes",offline:"Entités indisponibles",devices:"Appareils manquants",flow:"Partage Shabbat Flow",oref:"Source Oref",on:"Activé",off:"Désactivé",
    confirmImport:"Remplacer la configuration actuelle par cette sauvegarde ?",accepted:"Configuration enregistrée. L’intégration va se recharger.",invalid:"Fichier invalide ou trop volumineux.",failed:"Échec de la demande.",downloaded:"Configuration téléchargée.",
  },
  es:{title:"Pantalla de Shabat",intro:"Configura el panel, los perfiles y el gestor de alertas.",setup:"Configuración del panel",displays:"Gestión de pantallas",alerts:"Gestión Oref",backup:"Copia de configuración",settings:"Ajustes de integración",
    admin:"Se requiere acceso de administrador.",unavailable:"Ajustes no disponibles.",dashboardTitle:"Título del panel",path:"Ruta URL del panel",sidebar:"Mostrar en barra lateral",adminOnly:"Panel solo para administradores",includeTargets:"Incluir vistas de destinos",views:"Vistas del panel",
    create:"Crear panel",retry:"Completar configuración",manual:"Configuración manual",resource:"Recurso módulo JavaScript",manualHelp:"Para recursos YAML, registra el módulo manualmente y usa esta configuración.",
    confirmCreate:"¿Crear este panel y registrar el módulo si es necesario?",created:"Panel creado. Abre una vista.",conflict:"La ruta ya existe. Elige otra.",resourceConflict:"El recurso de esta URL tiene un tipo incompatible.",pending:"Panel creado, pero configuración sin guardar. Vuelve a intentarlo.",manualNeeded:"Registra el módulo manualmente o usa YAML.",
    export:"Descargar configuración",file:"Elegir copia de configuración",review:"Revisar configuración",apply:"Importar configuración",schedules:"Activar programaciones importadas",scheduleHelp:"Las programaciones están pausadas por defecto. Verifica los destinos antes de activarlas.",
    private:"El JSON incluye preferencias, fuentes, diseños y URL. Mantenlo privado.",replace:"La importación reemplaza ajustes, perfiles y destinos. Excluye alertas y simulaciones en curso.",
    profiles:"Perfiles",layouts:"Diseños",targets:"Destinos",previous:"Configuración actual",paused:"Programaciones pausadas",enabled:"Programaciones activas",missing:"Entidades ausentes",offline:"Entidades no disponibles",devices:"Dispositivos ausentes",flow:"Compartir Shabbat Flow",oref:"Fuente Oref",on:"Activado",off:"Desactivado",
    confirmImport:"¿Reemplazar la configuración actual con esta copia?",accepted:"Configuración guardada. Se recargará la integración.",invalid:"Archivo no válido o demasiado grande.",failed:"Error de la solicitud.",downloaded:"Configuración descargada.",
  },
  ru:{title:"Экран Шаббата",intro:"Настройте панель, профили дисплея и управление тревогами.",setup:"Настройка панели",displays:"Управление дисплеями",alerts:"Управление Ореф",backup:"Резервная копия настроек",settings:"Настройки интеграции",
    admin:"Требуется доступ администратора.",unavailable:"Настройки недоступны.",dashboardTitle:"Название панели",path:"URL панели",sidebar:"Показывать в боковой панели",adminOnly:"Только для администраторов",includeTargets:"Включить представления целей",views:"Представления панели",
    create:"Создать панель",retry:"Завершить настройку",manual:"Ручная настройка",resource:"Ресурс модуля JavaScript",manualHelp:"Для YAML зарегистрируйте модуль вручную и используйте эту конфигурацию.",
    confirmCreate:"Создать новую панель и зарегистрировать модуль при необходимости?",created:"Панель создана. Откройте представление.",conflict:"Этот путь уже существует. Выберите другой.",resourceConflict:"Ресурс по этому URL имеет несовместимый тип.",pending:"Панель создана, но конфигурация не сохранена. Повторите завершение.",manualNeeded:"Зарегистрируйте модуль вручную или используйте YAML.",
    export:"Скачать конфигурацию",file:"Выбрать резервную копию",review:"Проверить конфигурацию",apply:"Импортировать конфигурацию",schedules:"Включить импортированные расписания",scheduleHelp:"Расписания приостановлены по умолчанию. Сначала проверьте цели.",
    private:"JSON содержит настройки, ID источников, макеты и URL. Храните его в тайне.",replace:"Импорт заменяет настройки, профили и цели. Текущие тревоги и симуляции исключены.",
    profiles:"Профили",layouts:"Макеты",targets:"Цели",previous:"Текущая конфигурация",paused:"Приостановленные расписания",enabled:"Включённые расписания",missing:"Отсутствующие сущности",offline:"Недоступные сущности",devices:"Отсутствующие устройства",flow:"Общий доступ Shabbat Flow",oref:"Источник Ореф",on:"Включено",off:"Отключено",
    confirmImport:"Заменить текущую конфигурацию проверенной копией?",accepted:"Конфигурация сохранена. Интеграция будет перезагружена.",invalid:"Недопустимый или слишком большой файл.",failed:"Ошибка запроса.",downloaded:"Конфигурация скачана.",
  },
  ar:{title:"شاشة السبت",intro:"اضبط لوحة التحكم وملفات العرض ومدير التنبيهات.",setup:"إعداد لوحة التحكم",displays:"إدارة الشاشات",alerts:"إدارة الجبهة الداخلية",backup:"نسخ احتياطي للتكوين",settings:"إعدادات التكامل",
    admin:"يلزم وصول المسؤول.",unavailable:"الإعدادات غير متاحة.",dashboardTitle:"عنوان لوحة التحكم",path:"مسار لوحة التحكم",sidebar:"العرض في الشريط الجانبي",adminOnly:"لوحة للمسؤولين فقط",includeTargets:"تضمين عروض الأهداف",views:"عروض لوحة التحكم",
    create:"إنشاء لوحة التحكم",retry:"إكمال الإعداد",manual:"إعداد يدوي",resource:"مورد وحدة JavaScript",manualHelp:"لموارد YAML، سجّل الوحدة يدويًا واستخدم هذا التكوين.",
    confirmCreate:"إنشاء لوحة جديدة وتسجيل الوحدة عند الحاجة؟",created:"تم إنشاء اللوحة. افتح أحد العروض.",conflict:"هذا المسار موجود بالفعل. اختر مسارًا آخر.",resourceConflict:"المورد في هذا الرابط من نوع غير متوافق.",pending:"تم إنشاء اللوحة لكن لم يُحفظ التكوين. أعد المحاولة للإكمال.",manualNeeded:"سجّل الوحدة يدويًا أو استخدم YAML.",
    export:"تنزيل التكوين",file:"اختيار نسخة احتياطية",review:"مراجعة التكوين",apply:"استيراد التكوين",schedules:"تفعيل الجداول المستوردة",scheduleHelp:"الجداول متوقفة افتراضيًا. تحقق من الأهداف قبل التفعيل.",
    private:"يحتوي ملف JSON على التفضيلات ومعرّفات المصادر والتخطيطات والروابط. احتفظ به سرًا.",replace:"يستبدل الاستيراد الإعدادات والملفات والأهداف. لا يستورد حالة التنبيهات والمحاكاة.",
    profiles:"الملفات",layouts:"التخطيطات",targets:"الأهداف",previous:"التكوين الحالي",paused:"الجداول المتوقفة",enabled:"الجداول المفعّلة",missing:"كيانات مفقودة",offline:"كيانات غير متاحة",devices:"أجهزة مفقودة",flow:"مشاركة Shabbat Flow",oref:"مصدر الجبهة الداخلية",on:"مفعّل",off:"معطّل",
    confirmImport:"استبدال التكوين الحالي بهذه النسخة المراجعة؟",accepted:"تم حفظ التكوين. سيعاد تحميل التكامل.",invalid:"ملف غير صالح أو كبير جدًا.",failed:"فشل الطلب.",downloaded:"تم تنزيل التكوين.",
  },
};

const MAX_BYTES=1024*1024;
export class ShabbatKioskSetupPanel extends HTMLElement {
  set hass(hass){this._hass=hass;this.refresh();}
  set panel(panel){this._panel=panel;this.refresh();}
  set narrow(value){this._narrow=value;this.refresh();}
  get admin(){return this._hass?.user?.is_admin===true;}
  get settingsId(){
    const configured=this._panel?.config?.settings_entity||"sensor.shabbat_kiosk_settings";
    if(entityOf(this._hass,configured))return configured;
    const candidates=Object.entries(this._hass?.states||{}).filter(([,state])=>state.attributes?.display&&state.attributes?.configuration_entry_id);
    return candidates.length===1?candidates[0][0]:configured;
  }
  get display(){const state=entityOf(this._hass,this.settingsId);return state?.state==="ready"?state.attributes.display:null;}
  get language(){return selectedLanguage(this.display?.language,this._hass?.language);}
  get words(){return localizedWords(LABELS,"setup",this.language);}
  connectedCallback(){this.build();this.refresh();}
  build(){
    if(this.shadowRoot)return;
    this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML=`
      <style>
        :host{display:block;color:var(--primary-text-color,#263846);font:15px system-ui,sans-serif;background:var(--primary-background-color,#f4f7f5);min-height:100vh}
        main{max-width:1050px;margin:auto;padding:clamp(16px,4vw,42px);display:grid;gap:20px;box-sizing:border-box}
        header{display:flex;align-items:center;gap:14px}header ha-icon{color:var(--primary-color,#2b7282);--mdc-icon-size:42px}h1,h2,p{margin:0}h1{font-size:clamp(24px,4vw,38px);font-weight:650}h2{font-size:20px}
        .muted{color:var(--secondary-text-color,#596b72);font-size:14px;line-height:1.5}
        .tabs,.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}button,input{font:inherit;box-sizing:border-box;padding:10px 13px;border-radius:8px;border:1px solid var(--divider-color,#c7d2d4);background:var(--card-background-color,#fff);color:inherit}
        button{cursor:pointer;font-weight:600}button:disabled{opacity:.5;cursor:default}button[aria-pressed="true"],button.primary{background:var(--primary-color,#206294);color:white}
        button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--primary-color,#206294);outline-offset:2px}
        .box{background:var(--card-background-color,#fff);border:1px solid var(--divider-color,#d5dfe1);border-radius:14px;display:grid;gap:16px;padding:clamp(14px,3vw,25px)}
        .fields{display:grid;grid-template-columns:1fr 1fr;gap:14px}label{display:grid;gap:6px;font-weight:600;font-size:14px;min-width:0}label.check{display:flex;gap:8px;align-items:center;font-weight:500}input:not([type="checkbox"]){width:100%;min-width:0}
        ul{list-style:none;margin:0;padding:0;display:grid;gap:7px}li{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;padding:8px 10px;background:var(--secondary-background-color,#edf3f1);border-radius:6px;overflow-wrap:anywhere}
        a{color:var(--primary-color,#206294);font-weight:600;overflow-wrap:anywhere}code,pre{font:12px ui-monospace,monospace;overflow-wrap:anywhere;white-space:pre-wrap}pre{padding:12px;border-radius:8px;background:var(--secondary-background-color,#edf3f1)}
        summary{font-weight:600;cursor:pointer}.notice{border-inline-start:3px solid var(--primary-color,#206294);padding:8px 12px}
        [hidden]{display:none!important}#feedback:empty,#backupFeedback:empty{display:none}
        @media(max-width:600px){.fields{grid-template-columns:1fr}li{display:grid;gap:4px}}
      </style>
      <main>
        <header><ha-menu-button id="menu"></ha-menu-button><ha-icon icon="mdi:candle"></ha-icon><div><h1 id="title"></h1><p id="intro" class="muted"></p></div></header>
        <p class="muted" id="status"></p>
        <nav class="tabs" id="tabs"><button data-tab="setup" type="button"></button><button data-tab="displays" type="button"></button><button data-tab="alerts" type="button"></button><button data-tab="backup" type="button"></button><a id="settings" href="/config/integrations/integration/shabbat_kiosk"></a></nav>
        <section class="box" id="setup">
          <h2 id="setupTitle"></h2>
          <div class="fields"><label><span id="nameLabel"></span><input id="name" maxlength="80" value="Shabbat Kiosk"></label><label><span id="pathLabel"></span><input id="path" maxlength="64" value="shabbat-kiosk-display"></label></div>
          <label class="check"><input id="sidebar" type="checkbox" checked><span id="sidebarLabel"></span></label>
          <label class="check"><input id="adminOnly" type="checkbox"><span id="adminOnlyLabel"></span></label>
          <label class="check"><input id="includeTargets" type="checkbox" checked><span id="targetsLabel"></span></label>
          <h2 id="viewsTitle"></h2><ul id="views"></ul>
          <div class="actions"><button type="button" class="primary" id="create"></button></div>
          <p id="feedback" class="notice" role="status"></p>
          <details><summary id="manualTitle"></summary><p class="muted" id="manualHelp"></p><p id="resourceLabel"></p><code dir="ltr" id="resource"></code><pre dir="ltr" id="yaml"></pre></details>
        </section>
        <section id="displays" hidden></section><section id="alerts" hidden></section>
        <section class="box" id="backup" hidden>
          <h2 id="backupTitle"></h2><p id="private" class="muted"></p><div class="actions"><button id="export" type="button"></button></div>
          <p id="replace" class="muted"></p><label><span id="fileLabel"></span><input id="file" type="file" accept=".json,application/json"></label>
          <label class="check"><input id="enableSchedules" type="checkbox"><span id="schedulesLabel"></span></label><p class="muted" id="scheduleHelp"></p>
          <div class="actions"><button id="review" type="button"></button><button id="apply" type="button" class="primary" disabled></button></div><ul id="report"></ul><p class="notice" id="backupFeedback" role="status"></p>
        </section>
      </main>`;
    this.el=id=>this.shadowRoot.getElementById(id);
    this.tab="setup";
    for(const node of this.shadowRoot.querySelectorAll("[data-tab]"))node.addEventListener("click",()=>{this.tab=node.dataset.tab;this.refresh();});
    for(const id of ["name","path","sidebar","adminOnly","includeTargets"])this.el(id).addEventListener("input",()=>{this.createdPath=null;this.renderPlan();});
    this.el("create").addEventListener("click",()=>this.create());
    this.el("export").addEventListener("click",()=>this.download());
    this.el("file").addEventListener("change",()=>this.readFile());
    this.el("enableSchedules").addEventListener("change",()=>{this.review=null;this.renderReview();});
    this.el("review").addEventListener("click",()=>this.validate());
    this.el("apply").addEventListener("click",()=>this.apply());
  }
  refresh(){
    if(!this.el)return;
    const w=this.words,ready=this.admin&&Boolean(this.display),language=this.language;
    const main=this.shadowRoot.querySelector("main");main.dir=rtl(language)?"rtl":"ltr";main.lang=language;
    this.el("menu").hass=this._hass;this.el("menu").narrow=Boolean(this._narrow);this.el("menu").hidden=!this._narrow;
    const labels={title:"title",intro:"intro",settings:"settings",setupTitle:"setup",backupTitle:"backup",nameLabel:"dashboardTitle",pathLabel:"path",
      sidebarLabel:"sidebar",adminOnlyLabel:"adminOnly",targetsLabel:"includeTargets",viewsTitle:"views",create:this.pending?"retry":"create",
      manualTitle:"manual",resourceLabel:"resource",manualHelp:"manualHelp",private:"private",replace:"replace",export:"export",fileLabel:"file",schedulesLabel:"schedules",scheduleHelp:"scheduleHelp",review:"review",apply:"apply"};
    for(const [id,key] of Object.entries(labels))this.el(id).textContent=w[key];
    this.el("resource").textContent=KIOSK_RESOURCE;
    this.el("status").textContent=!this.admin?w.admin:!this.display?w.unavailable:"";
    this.el("tabs").hidden=!ready;
    for(const name of ["setup","displays","alerts","backup"])this.el(name).hidden=!ready||this.tab!==name;
    for(const item of this.shadowRoot.querySelectorAll("[data-tab]")){
      item.textContent=w[item.dataset.tab];item.setAttribute("aria-pressed",String(this.tab===item.dataset.tab));
      item.disabled=Boolean(this.busy);
    }
    if(ready&&["displays","alerts"].includes(this.tab)){
      const section=this.el(this.tab);
      let card=section.firstElementChild;
      if(!card){card=document.createElement(this.tab==="displays"?"shabbat-kiosk-manager":"shabbat-kiosk-admin");section.append(card);}
      if(card.setupSettings!==this.settingsId){card.setConfig({settings_entity:this.settingsId});card.setupSettings=this.settingsId;}
      card.hass=this._hass;
    }
    this.renderPlan();this.renderReview();
  }
  makePlan(){
    return dashboardPlan({title:this.el("name").value,urlPath:this.el("path").value,profiles:this.display?.profiles,targets:this.display?.targets,
      sidebar:this.el("sidebar").checked,adminOnly:this.el("adminOnly").checked,includeTargets:this.el("includeTargets").checked,settingsEntity:this.settingsId});
  }
  renderPlan(){
    const ready=this.admin&&Boolean(this.display);
    let plan;
    try{plan=this.makePlan();}catch{}
    this.el("views").replaceChildren();
    if(plan){
      for(const item of plan.links){
        const row=document.createElement("li"),name=document.createElement("strong"),url=document.createElement(this.createdPath===plan.metadata.url_path?"a":"code");
        name.textContent=item.title;url.textContent=item.url;url.dir="ltr";
        if(url.tagName==="A")url.href=item.url;
        row.append(name,url);this.el("views").append(row);
      }
      this.el("yaml").textContent=JSON.stringify(plan.config,null,2);
    }else this.el("yaml").textContent="";
    if(this.pending&&this.pending.path!==this.el("path").value)this.pending=null;
    this.el("create").textContent=this.words[this.pending?"retry":"create"];
    this.el("create").disabled=!ready||!plan||Boolean(this.busy);
    for(const key of ["name","path","sidebar","adminOnly","includeTargets"])this.el(key).disabled=!ready||Boolean(this.busy);
  }
  async create(){
    if(!this.admin||!this.display||this.busy)return;
    const w=this.words;
    let plan;
    try{plan=this.makePlan();}catch(error){this.el("feedback").textContent=error.message;return;}
    if(!window.confirm(w.confirmCreate))return;
    this.busy=true;this.refresh();
    try{
      const result=await provisionDashboard(msg=>this._hass.callWS(msg),plan,this.pending);
      this.pending=result.pending||null;
      if(result.status==="created")this.createdPath=result.path;
      this.el("feedback").textContent=w[({created:"created",conflict:"conflict",resource_conflict:"resourceConflict",pending:"pending",manual:"manualNeeded"})[result.status]]||w.failed;
    }catch(error){this.el("feedback").textContent=error.message||w.failed;}
    finally{this.busy=false;this.refresh();}
  }
  async download(){
    if(!this.admin||this.busy||!this.display)return;
    try{
      const data=await this._hass.callWS({type:"shabbat_kiosk/configuration/export"});
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
      const link=document.createElement("a");link.href=url;link.download="shabbat-kiosk-configuration-"+new Date().toISOString().slice(0,10)+".json";
      this.shadowRoot.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      this.el("backupFeedback").textContent=this.words.downloaded;
    }catch(error){this.el("backupFeedback").textContent=error.message||this.words.failed;}
  }
  async readFile(){
    this.documentBackup=null;this.review=null;
    const file=this.el("file").files[0];
    try{
      if(!file||file.size>MAX_BYTES)throw new Error(this.words.invalid);
      this.documentBackup=JSON.parse(await file.text());
      this.el("backupFeedback").textContent="";
    }catch(error){this.el("backupFeedback").textContent=this.words.invalid;}
    this.renderReview();
  }
  async validate(){
    if(!this.admin||this.busy||!this.display||!this.documentBackup)return;
    this.busy=true;this.refresh();
    try{
      this.review=await this._hass.callWS({type:"shabbat_kiosk/configuration/validate",backup:this.documentBackup,enable_schedules:this.el("enableSchedules").checked});
      this.el("backupFeedback").textContent="";
    }catch(error){this.review=null;this.el("backupFeedback").textContent=error.message||this.words.failed;}
    finally{this.busy=false;this.refresh();}
  }
  renderReview(){
    const ready=this.admin&&Boolean(this.display)&&!this.busy;
    for(const key of ["export","file","enableSchedules"])this.el(key).disabled=!ready;
    this.el("review").disabled=!ready||!this.documentBackup;
    this.el("apply").disabled=!ready||!this.review;
    const report=this.el("report");report.replaceChildren();
    if(!this.review)return;
    const w=this.words,r=this.review;
    const rows=[
      [w.previous,r.replaces_profiles.join(", ")+" · "+r.replaces_layouts+" "+w.layouts+" · "+r.replaces_targets+" "+w.targets],
      [w.profiles,r.profiles.join(", ")],[w.layouts,r.layouts],[w.targets,r.targets],
      [w.paused,r.paused_schedules],[w.enabled,r.enabled_schedules],["KSYM",r.ksym_enabled?w.on:w.off],[w.flow,r.flow_enabled?w.on:w.off],[w.oref,r.oref_enabled?w.on:w.off],
      [w.missing,r.missing_entities.join(", ")||"—"],[w.offline,r.unavailable_entities.join(", ")||"—"],[w.devices,r.missing_devices.join(", ")||"—"],
    ];
    for(const [label,value] of rows){
      const row=document.createElement("li"),name=document.createElement("strong"),content=document.createElement("span");
      name.textContent=label;content.textContent=String(value);content.dir="auto";row.append(name,content);report.append(row);
    }
  }
  async apply(){
    if(!this.admin||this.busy||!this.review||!this.documentBackup||!window.confirm(this.words.confirmImport))return;
    this.busy=true;this.refresh();
    try{
      await this._hass.callWS({type:"shabbat_kiosk/configuration/import",backup:this.documentBackup,enable_schedules:this.el("enableSchedules").checked,confirmed:true,digest:this.review.digest});
      this.documentBackup=null;this.review=null;this.el("file").value="";
      this.el("backupFeedback").textContent=this.words.accepted;
    }catch(error){this.review=null;this.el("backupFeedback").textContent=error.message||this.words.failed;}
    finally{this.busy=false;this.refresh();}
  }
}
if(!customElements.get("shabbat-kiosk-setup-panel"))customElements.define("shabbat-kiosk-setup-panel",ShabbatKioskSetupPanel);
