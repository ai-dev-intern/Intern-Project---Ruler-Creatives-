import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/shared/ui'
import PostTasks from '@/features/post-tasks/PostTasks'

export default function BusinessStudio() {
  const [section, setSection] = useState<'ideas' | 'todo'>('ideas')
  const navigate = useNavigate()
  return (
    <div className="flow">
      <PageHeader
        title="Smart Content Studio"
        description="Keep your content ideas organized and move each one through your to-do list."
      />
      <div className="studio-slide-controls" role="group" aria-label="Smart Studio sections">
        {(['ideas', 'todo'] as const).map((id) => <Button key={id} variant={section === id ? 'default' : 'outline'} aria-pressed={section === id} onClick={() => setSection(id)}>{id === 'ideas' ? 'Idea Bank' : 'To do'}</Button>)}
      </div>
      {section === 'ideas' && <section aria-label="Idea Bank" className="studio-idea-bank">
        <PageHeader
          title="Idea Bank"
          description="Keep promising topics close, then work through your next post ideas."
        />
        <Button variant="outline" onClick={() => void navigate('/to-do?new=1')}>Save an idea</Button>
      </section>}
      {section === 'todo' && <PostTasks embedded />}
    </div>
  )
}
