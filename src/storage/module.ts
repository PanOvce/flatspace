import { defineModule } from '@/contracts'
import { projectStore } from '@/core'
import { ProjectsPanel } from './ProjectsPanel'
import { storage } from './service'
import { pictureOf } from './TemplatePicture'
import { draw, templates } from './templates'

export default defineModule({
  name: 'storage',
  setup({ provide, registries }) {
    provide('storage', storage)
    registries.panels.add({
      id: 'storage.projects',
      place: 'project',
      label: 'storage:projects',
      Panel: ProjectsPanel,
    })
    templates.forEach((template, index) => {
      registries.starts.add({
        id: `storage.${template}`,
        order: 30 + index,
        label: `storage:${template}`,
        Picture: pictureOf(template),
        // Into the open project, which is still empty, so that no empty one is left behind.
        run(title) {
          projectStore.edit('storage:template', (level, project) => {
            draw(level, project, template)
            project.name ||= title
          })
          registries.actions.get('editor2d.fit')?.run()
        },
      })
    })
  },
})
