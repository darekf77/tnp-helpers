//#region imports
import {
  config,
  fileName,
  folderName,
  Utils,
  UtilsFilesFoldersSync,
} from 'tnp-core/src';
import { Helpers, _, crossPlatformPath, fse, path } from 'tnp-core/src';

import { HelpersTaon } from '../../index';

import { BaseFeatureForProject } from './base-feature-for-project';
import type { BaseProject } from './base-project';
//#endregion

export class BaseFileFoldersOperations<
  PROJECT extends BaseProject = any,
> extends BaseFeatureForProject<PROJECT> {
  //#region files and folders to copy when copying project
  /**
   * Relative to project root
   * @returns list of files and folders to copy when copying project
   */
  protected fielsAndFoldersToCopy(): string[] {
    return Utils.uniqArray([
      folderName._bin,
      folderName.src,
      '.github',
      '.vscode',
      'docs-config.jsonc',
      'logo.png',
      'sub-projects',
      folderName.docs,
      fileName.taon_jsonc,
      fileName.package_json,
      fileName.README_MD,
      ...(HelpersTaon.getValueFromJSONC(
        this.project.pathFor(fileName.taon_jsonc),
        'resources',
      ) || []),
    ]);
  }
  //#endregion

  //#region move project to
  async moveProjectTo(destination: string): Promise<void> {
    await this.copyProjectTo(destination);
    this.deleteProject();
  }
  //#endregion

  //#region delete project
  deleteProject(options?: { skipChildren?: boolean }): void {
    //#region @backendFunc
    options = options || {};

    const removeProj = (proj: BaseProject) => {
      try {
        fse.unlinkSync(proj.pathFor(folderName.node_modules));
      } catch (error) {}
      Helpers.removeSymlinks(proj.location);
      Helpers.removeSymlinks(proj.pathFor(folderName.node_modules));
      if (!options.skipChildren) {
        for (const child of this.project.children) {
          removeProj(child);
        }
      }
    };

    removeProj(this.project);

    Helpers.remove(this.project.location);
    // this.ins.remove(this.project);
    //#endregion
  }
  //#endregion

  //#region copy project to
  async copyProjectTo(
    destination: string,
    options?: { skipChildren?: boolean },
  ): Promise<void> {
    //#region @backendFunc
    options = options || {};
    const fielsAndFoldersToCopy = this.fielsAndFoldersToCopy();

    const copyProj = async (proj: BaseProject, rootDest: string) => {
      for (const relativePath of fielsAndFoldersToCopy) {
        const sourcePath = proj.pathFor(relativePath);
        const destPath = crossPlatformPath([
          rootDest,
          proj.basename,
          relativePath,
        ]);

        if (Helpers.exists(sourcePath)) {
          if (Helpers.isFolder(sourcePath)) {
            Helpers.log(`Copying folder ${sourcePath} to ${destPath}`);
            const filter = HelpersTaon.filterDontCopy(
              ['node_modules', '.tnp', '.taon'],
              proj.location,
            );
            UtilsFilesFoldersSync.copy(sourcePath, destPath, {
              copySymlinksAsFiles: false,
              recursive: true,
              filter,
            });
          } else {
            Helpers.log(`Copying file ${sourcePath} to ${destPath}`);
            UtilsFilesFoldersSync.copyFile(sourcePath, destPath);
          }
        } else {
          Helpers.warn(`Path ${sourcePath} does not exist. Skipping...`);
        }
      }
      // const copiedProject = this.project.ins.From([rootDest, proj.basename]);
      // if (!copiedProject) {
      //   throw new Error(
      //     `Project was not copied correctly. Cannot find it in ${crossPlatformPath([rootDest, proj.basename])}`,
      //   );
      // }
      // try {
      //   await copiedProject.init();
      // } catch (error) {}

      if (!options.skipChildren) {
        const children = proj.children.filter(
          f => f.location !== proj.location,
        ); // prevent self
        for (const child of children) {
          await copyProj(child, crossPlatformPath([rootDest, proj.basename]));
          // this.ins.add(
          //   this.ins.From([destination, path.basename(child.location)]),
          // );
        }
        // try {
        //   await copiedProject.refreshChildrenProjects();
        // } catch (error) {}
      }
    };

    await copyProj(this.project, destination);
    // this.ins.add(this.ins.From(destination));
    //#endregion
  }
  //#endregion
}
