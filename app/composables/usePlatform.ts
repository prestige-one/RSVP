export function usePlatform() {
  const profile = useState<{ id:string; name:string; email:string; role:string } | null>('profile',()=>null);
  const errorText = (err: any) => {
    const issue = err?.data?.data?.[0]?.message || err?.data?.data?.issues?.[0]?.message;
    return issue || err?.data?.statusMessage || err?.data?.message || err?.statusMessage || err?.message || 'Something went wrong. Please try again.';
  };
  function dateLabel(value: string, timezone = 'Asia/Dubai') {
    return new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:timezone}).format(new Date(value));
  }
  return {profile,errorText,dateLabel};
}
