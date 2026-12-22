const MessageBrief=(()=>{
  const rules=[
    [0,"Подтверждение доступа к аккаунту",/код (?:для |подтверждения|входа)|одноразов|one.time (?:code|password)|verification code|verify your (?:account|email)|security code/i],
    [0,"Изменение пароля",/сброс пароля|восстановлени. пароля|password reset|reset your password|смен[ае] пароля/i],
    [0,"Уведомление о входе в аккаунт",/вход в (?:аккаунт|систему)|новый вход|выполнен вход|new sign.in|security alert|new login/i],
    [2,"Информация о возврате средств",/возврат (?:денег|средств|платежа)|refund (?:issued|processed|confirmation)/i],
    [2,"Подтверждение оплаты",/плат[её]ж (?:принят|выполнен|получен|прош[её]л)|чек (?:от|по|за)|кассовый чек|оплата прошла|payment (?:received|successful|confirmed)|your receipt|thank you for your payment/i],
    [2,"Счёт или условия оплаты",/сч[её]т (?:на оплату|№|от |за )|оплатите|к оплате|сумма платежа|списание средств|выставлен сч[её]т|\binvoice\b|payment (?:due|failed|reminder|method)|amount due|billing statement/i],
    [2,"Подписка и условия продления",/продлени[ея] подписки|подписка (?:истекает|продлена|заканчивается)|автопродлен|subscription (?:will|expires|renew|payment|canceled)|renew your subscription/i],
    [0,"Сведения о доставке",/посылк|курьер|доставк[аиу] (?:от|заказа)|заказ доставлен|out for delivery|has shipped|tracking number/i],
    [0,"Сведения о заказе",/заказ (?:№|от |оформлен|принят)|your order|order confirmation/i],
    [0,"Сведения о бронировании",/бронировани[ея]|ваши билеты|booking confirmation|your reservation|flight itinerary/i],
    [3,"Приглашение на встречу",/приглашение на встречу|приглашение:|встреча с |\binvitation:|meeting invitation|join (?:my|our|the) meeting|calendar invite/i],
    [3,"Предложение о сотрудничестве",/предложение о сотрудничестве|предлагаю познакомиться|совместной работ[ые]|partnership proposal|collaboration proposal|introducing you to/i],
    [3,"Отклик или вакансия",/ваканси[яиюй]|ваш отклик|приглашение на собеседование|job application|job opening|interview invitation/i],
    [4,"Обсуждение договора",/подпиш(?:и|ите) договор|проект договора|согласовани[ея] договора|sign (?:the |your )?(?:contract|agreement)|contract draft/i],
    [4,"Материалы проекта",/макет[аы]? (?:для |проект)|техническ(?:ое|ого) задани|по проекту|материалы (?:по |для )?проект|презентаци[яю] проекта|project (?:proposal|update|plan|brief|materials)|design review/i],
    [0,"Расписание мероприятия",/вебинар|приглашаем на конференцию|webinar|event schedule|event reminder/i],
    [0,"Обращение в поддержку",/обращение №|служб[ауы] поддержки|support ticket|support request/i],
    [0,"Уведомление о сообщении",/новое сообщение|отправил[аи]? вам|прокомментировал|sent you a message|mentioned you|new comment/i],
    [0,"Скидки и специальные предложения",/скидк[аиу]|промокод|распродаж|спецпредложени|limited.time offer|% off|discount code|flash sale/i],
    [0,"Обзор новостей",/дайджест|новости (?:недели|месяца)|еженедельн|newsletter|weekly digest|weekly update/i]
  ];
  const labels=new Int16Array(count).fill(-2);
  function topic(i){
    if(labels[i]===-2){
      const row=archive.letters?.[i]||[];
      const subject=row[1]||"";
      let index=rules.findIndex(rule=>rule[2].test(subject));
      if(index<0)index=rules.findIndex(rule=>rule[2].test(row[2]||""));
      labels[i]=index;
    }
    return rules[labels[i]];
  }
  function fallback(r){
    if(r.flags&2)return studioT("Письмо в карантине. Проверьте оригинал.");
    const role=topic(r.id)?.[1];
    if(role)return studioT(role)+(r.sender?" · "+r.sender:"");
    if(!r.snippet&&!r.subject)return studioT("Текст и тема отсутствуют.");
    if(r.subject)return studioT("Тема письма")+" · "+r.subject;
    if(r.sender)return studioT(r.primary===5?"Рассылка от":"Получено письмо от")+" "+r.sender;
    return studioT("Содержание доступно в оригинале.");
  }
  function compose(r,line,subjectOnly){
    if(!line)return fallback(r);
    const cleaned=line.replace(/^(?:Здравствуйте|Добрый день|Hello|Hi|Dear [^,]{1,32})[,!.\s]+/iu,"").trim()||line;
    const text=cleaned.length>184?cleaned.slice(0,183).replace(/\s+\S*$/u,"")+"…":cleaned;
    if(subjectOnly)return studioT("Видна только тема письма.")+" "+text;
    const role=topic(r.id)?.[1];
    if(!role||text.length>135)return text;
    const label=studioT(role);
    return text.toLocaleLowerCase().startsWith(label.toLocaleLowerCase())?text:label+". "+text;
  }
  return {theme:i=>topic(i)?.[0]||0,compose,fallback};
})();
