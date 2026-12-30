/* Shared paging logic; no credentials or private data access. */
(function(root){
  async function bugReports(rpc,{search='',status='',offset=0}={}){
    const end=offset+51;
    const sources=await Promise.all(['bugs','legacy_bugs'].map(async kind=>{
      const rows=[];
      for(let start=0;start<end;start+=50){
        const page=await rpc('operator_list',{p_kind:kind,p_search:search,p_status:status,p_offset:start});
        rows.push(...page.slice(0,50).map(row=>({...row,case_kind:kind})));
        if(page.length<=50)break;
      }
      return rows;
    }));
    return sources.flat().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))||String(b.id).localeCompare(String(a.id))||a.case_kind.localeCompare(b.case_kind)).slice(offset,end);
  }
  const STATES={new:'이메일 보내기 전',sent:'답장 기다리는 중',approved:'가입 번호 보냄',done:'가입 완료'};
  const guardianRow=row=>({...row,title_state:STATES[row.state],title:`${row.guardian_name} · ${STATES[row.state]}`,body:row.guardian_email});
  const SITE='https://ohjunho.com';
  // 개인정보 보호법 15조 2항·22조의2·23조: 항목, 목적, 기간, 거부할 권리를 알리고 민감정보는 따로 묻는다.
  const askMail=row=>({subject:'[하루를 담다] 자녀의 가입에 보호자 동의가 필요합니다',body:`${row.guardian_name} 님, 안녕하세요. '하루를 담다' 운영자입니다.

만 14세 미만 이용자가 ${row.guardian_name} 님을 보호자로 적고 가입을 요청했습니다. 개인정보 보호법에 따라 보호자가 동의해야 가입할 수 있습니다. 아래 내용을 확인해 주세요.

[동의 1] 이용약관과 개인정보 처리 (필수)
- 처리하는 정보: 이메일, 비밀번호(암호화), 이름(표시 이름), 이용자가 저장한 기록·사진·파일, 광장에 공유한 글, 문의 내용, 접속 기록과 오류 기록
- 목적: 가입과 로그인, 기록 저장과 표시, 광장 운영, 문의 답변, 오류 해결과 부정 이용 방지
- 보관 기간: 계정을 삭제할 때까지. 문의와 신고는 처리하고 1년, 오류 기록은 90일, 이용 제한 기록은 3년 동안 보관합니다.
- 이용약관: ${SITE}/terms.html
- 개인정보처리방침: ${SITE}/privacy.html
- 동의하지 않을 수 있습니다. 동의하지 않으면 가입할 수 없습니다.

[동의 2] 민감정보 저장 (선택)
- 저장하는 정보: 이용자가 기록에 적은 건강, 종교·신념, 정치적 견해, 성생활에 관한 내용
- 목적: 기록 저장과 표시
- 보관 기간: 기록이나 계정을 삭제할 때까지
- 동의하지 않아도 모든 기능을 이용할 수 있습니다. 이 경우 위 내용은 기록에 적지 않도록 알려 주세요.

동의하시면 아래 내용을 적어 이 메일에 답장해 주세요.

보호자 이름: ${row.guardian_name}
동의 1: 동의함
동의 2: 동의함 / 동의하지 않음 (하나만 남겨 주세요)

답장을 확인하면 가입 번호를 보내 드립니다. 30일 안에 답장하지 않으면 보호자의 이름과 이메일을 삭제합니다. 가입을 요청한 적이 없다면 답장하지 않으셔도 됩니다.
가입한 뒤에도 이 주소로 연락해 동의를 거두거나 자녀의 정보를 보고, 고치고, 삭제하도록 요청할 수 있습니다.`});
  const codeMail=(row,code)=>({subject:'[하루를 담다] 가입 번호를 보내 드립니다',body:`${row.guardian_name} 님, 답장을 확인했습니다. 감사합니다.

가입 번호: ${code}

자녀가 가입을 요청한 기기에서 '가입 번호를 받았나요?'를 누르고 이 번호를 입력하면 가입을 계속할 수 있습니다. 번호는 7일 동안 쓸 수 있습니다.

동의를 거두고 싶으면 언제든 이 주소로 알려 주세요.`});
  const REASONS={spam:'스팸 · 반복 홍보',harassment:'괴롭힘 · 공격',hate:'혐오 · 차별',sexual:'성적 콘텐츠',violence:'폭력 · 위협',privacy:'개인정보 침해',copyright:'저작권 · 권리 침해',illegal:'불법 행위',other:'기타'};
  // 정지되거나 삭제된 회원은 앱에 들어올 수 없어 알림함을 볼 수 없다. 그래서 이 안내는 운영자가 이메일로 보낸다.
  const RESULT={ban:['계정 이용이 7일 동안 제한됩니다','오늘부터 7일 동안 로그인과 앱 이용이 제한됩니다. 저장한 기록은 삭제하지 않으며, 7일이 지나면 다시 이용할 수 있습니다.'],permanent_ban:['계정 이용이 제한됩니다','제한을 해제할 때까지 로그인과 앱 이용이 제한됩니다. 저장한 기록은 삭제하지 않았습니다.'],unban:['계정 이용 제한을 해제했습니다','지금부터 다시 로그인하고 앱을 이용할 수 있습니다.'],delete:['계정을 삭제했습니다','계정과 저장한 기록, 사진과 파일을 삭제했습니다. 삭제한 내용은 복구할 수 없습니다.']};
  const accountMail=(name,action,reason)=>({subject:`[하루를 담다] ${RESULT[action][0]}`,body:`${name} 님, 안녕하세요. '하루를 담다' 운영자입니다.

${RESULT[action][1]}

이유: ${reason}${action==='unban'?'':`

이 조치가 잘못되었다고 생각하시면 이 메일에 답장해 주세요.
이용약관: ${SITE}/terms.html`}`});
  root.OperatorData={bugReports,guardianRow,askMail,codeMail,accountMail,REASONS};
})(globalThis);
