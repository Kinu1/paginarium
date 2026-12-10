import type { YearState } from "../../../../shared/contracts.js";
import { DomainError } from "../../shared/domain-error.js";
import type {
  BookChanges,
  BookMetadata,
  Cover,
  LibraryRepository,
  NewBook,
  YearChanges,
} from "./library.repository.js";
import { bookIssues, completeReadings, identityOf } from "./reading-policy.js";

export class LibraryService {
  constructor(private readonly repository: LibraryRepository) {}

  list(owner: string) {
    return this.repository.list(owner);
  }

  add(owner: string, book: NewBook, cover?: Cover) {
    return this.repository.add(owner, book, identityOf(book), cover);
  }

  async metadata(
    owner: string,
    id: string,
    input: BookMetadata,
    cover?: Cover,
  ) {
    if (
      !cover &&
      input.title === undefined &&
      input.author === undefined &&
      input.coverUrl === undefined
    )
      throw new DomainError("invalid", "Informe ao menos uma alteração.");
    return this.repository.metadata(
      owner,
      id,
      input,
      (current) => identityOf({ ...current, ...input }),
      cover,
    );
  }

  async cover(owner: string, id: string) {
    const cover = await this.repository.cover(owner, id);
    if (!cover) throw new DomainError("not-found", "Capa não encontrada.");
    return cover;
  }

  remove(owner: string, id: string, revision: number) {
    return this.repository.remove(owner, id, revision);
  }

  async save(owner: string, id: string, input: BookChanges) {
    const issue = bookIssues(input)[0];
    if (issue) throw new DomainError("invalid", issue.message);
    const { revision, readings, ...fields } = input;
    return this.repository.save(owner, id, revision, fields, (previous) =>
      completeReadings(readings, previous),
    );
  }

  async year(owner: string, year: number): Promise<YearState> {
    return (
      (await this.repository.year(owner, year)) ?? {
        revision: 0,
        squares: {},
        squareLabels: {},
        letters: {},
        colors: {},
        monthly: {},
        rounds: {},
      }
    );
  }

  saveYear(owner: string, year: number, state: YearChanges) {
    const maps = [
      state.squares,
      state.letters,
      state.colors,
      state.monthly,
      state.rounds,
    ];
    const ids = new Set(maps.flatMap((map) => Object.values(map)));
    ids.delete("*");
    return this.repository.saveYear(owner, year, state, [...ids]);
  }
}
